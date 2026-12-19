using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using LManage.Application.Features.AiAdvisor.Providers;
using Microsoft.Extensions.Options;

namespace LManage.Infrastructure.AI;

public sealed class GroqChatClient : IGroqChatClient
{
    private readonly HttpClient _httpClient;
    private readonly GroqOptions _options;

    public GroqChatClient(
        HttpClient httpClient,
        IOptions<GroqOptions> options)
    {
        _httpClient = httpClient;
        _options = options.Value;

        if (string.IsNullOrWhiteSpace(_options.ApiKey))
            throw new InvalidOperationException(
                "Groq API key is not configured.");

        _httpClient.BaseAddress = new Uri(_options.BaseUrl);
        _httpClient.Timeout = TimeSpan.FromSeconds(60);
    }

    public async Task<GroqChatResponse> CompleteAsync(
        IReadOnlyList<GroqChatMessage> messages,
        IReadOnlyList<JsonObject>? tools = null,
        CancellationToken cancellationToken = default)
    {
        var requestMessages = messages.Select(message =>
        {
            var item = new Dictionary<string, object?>
            {
                ["role"] = message.Role
            };

            if (message.Content is not null)
                item["content"] = message.Content;

            if (message.ToolCallId is not null)
                item["tool_call_id"] = message.ToolCallId;

            if (message.Name is not null)
                item["name"] = message.Name;

            if (message.ToolCalls is { Count: > 0 })
            {
                item["tool_calls"] = message.ToolCalls.Select(call => new
                {
                    id = call.Id,
                    type = "function",
                    function = new
                    {
                        name = call.Name,
                        arguments = call.Arguments
                    }
                }).ToList();
            }

            return item;
        }).ToList();

        var payload = new Dictionary<string, object?>
        {
            ["model"] = _options.Model,
            ["messages"] = requestMessages,
            ["temperature"] = 0.2
        };

        if (tools is { Count: > 0 })
            payload["tools"] = tools;

        using var request = new HttpRequestMessage(
            HttpMethod.Post,
            "chat/completions");

        request.Headers.Authorization =
            new AuthenticationHeaderValue(
                "Bearer",
                _options.ApiKey);

        request.Content = JsonContent.Create(payload);

        using var response = await _httpClient.SendAsync(
            request,
            cancellationToken);

        var responseBody = await response.Content.ReadAsStringAsync(
            cancellationToken);

        if (!response.IsSuccessStatusCode)
        {
            throw new HttpRequestException(
                $"Groq API returned {(int)response.StatusCode}: " +
                responseBody);
        }

        using var document = JsonDocument.Parse(responseBody);

        var choice = document.RootElement
            .GetProperty("choices")[0];

        var messageElement = choice.GetProperty("message");

        var result = new GroqChatResponse
        {
            Content = messageElement.TryGetProperty(
                "content", out var content) &&
                content.ValueKind == JsonValueKind.String
                    ? content.GetString()
                    : null,

            FinishReason = choice.TryGetProperty(
                "finish_reason", out var reason)
                    ? reason.GetString()
                    : null
        };

        if (messageElement.TryGetProperty(
            "tool_calls", out var toolCalls) &&
            toolCalls.ValueKind == JsonValueKind.Array)
        {
            foreach (var toolCall in toolCalls.EnumerateArray())
            {
                var function = toolCall.GetProperty("function");

                result.ToolCalls.Add(new GroqToolCall
                {
                    Id = toolCall.GetProperty("id").GetString()!,
                    Name = function.GetProperty("name").GetString()!,
                    Arguments = function.GetProperty("arguments").GetString()!
                });
            }
        }

        return result;
    }
}