using System.Text.Json.Nodes;

namespace LManage.Application.Features.AiAdvisor.Providers;

public interface IGroqChatClient
{
    Task<GroqChatResponse> CompleteAsync(
        IReadOnlyList<GroqChatMessage> messages,
        IReadOnlyList<JsonObject>? tools = null,
        CancellationToken cancellationToken = default);
}

public sealed class GroqChatMessage
{
    public string Role { get; set; } = string.Empty;
    public string? Content { get; set; }
    public string? ToolCallId { get; set; }
    public string? Name { get; set; }
    public List<GroqToolCall>? ToolCalls { get; set; }
}

public sealed class GroqToolCall
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Arguments { get; set; } = "{}";
}

public sealed class GroqChatResponse
{
    public string? Content { get; set; }
    public List<GroqToolCall> ToolCalls { get; set; } = [];
    public string? FinishReason { get; set; }
}