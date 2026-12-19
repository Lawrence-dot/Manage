
using System.Text.Json;
using System.Text.Json.Nodes;
using LManage.API.Helpers;
using LManage.Application.Abstractions;
using LManage.Application.Contracts;
using LManage.Application.Features.AiAdvisor.Providers;
using LManage.Application.Features.AiAdvisor.Tools;
using LManage.Domain.Entities;
using LManage.Domain.Enums;
using LManage.Infrastructure.AI;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace LManage.API.Controllers;

[ApiController]
[Authorize]
[Route("api/ai-advisor")]
public sealed class AiAdvisorController(
    IAppDbContext db,
    ICurrentBusiness current,
    IGroqChatClient groq,
    AiAdvisorToolExecutor toolExecutor,
    IOptions<GroqOptions> groqOptions,
    IConfiguration configuration,
    ILogger<AiAdvisorController> logger) : ControllerBase
{
    private const string ProviderName = "Groq";
    private const int ConversationHistoryLimit = 20;

    private const string SystemPrompt = """
        You are LManage AI Advisor, a financial assistant for small businesses
        and market traders.

        Help business owners understand their recorded debts, customers,
        suppliers, payments, receivables, payables and cash flow.

        IMPORTANT RULES:

        1. Use the available financial tools to retrieve business information.
        2. Never invent financial figures, customer names, payment records
           or business information.
        3. Base financial answers on the tool results.
        4. Clearly distinguish customer receivables from supplier payables.
        5. Distinguish outstanding balances from payments received.
        6. If information is unavailable, say so clearly.
        7. Do not claim to know the business's cash balance unless a tool
           explicitly provides a verified cash balance.
        8. Never assume that a debt has been paid unless the records confirm it.
        9. Explain financial information in simple language suitable for
           a small business owner.
        10. When appropriate, provide practical suggestions based on the
            available records.
        11. You are read-only. Never claim to create, update, delete,
            reverse or record financial transactions.
        12. Do not expose internal tool names, implementation details,
            database identifiers or technical errors to the user.

        Use Nigerian Naira formatting only when the business's currency
        is known to be NGN. Otherwise, do not assume a currency.
        """;

    [HttpPost("messages")]
    public async Task<ActionResult<AdvisorAnswerResponse>> Ask(
        AskAdvisorRequest request,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.Message))
        {
            return BadRequest(new
            {
                message = "Please enter a message."
            });
        }

        var messageText = request.Message.Trim();

        AiConversation conversation;

        if (request.ConversationId.HasValue)
        {
            conversation = await db.AiConversations
                .SingleOrDefaultAsync(
                    x => x.Id == request.ConversationId.Value
                         && x.BusinessId == current.BusinessId
                         && x.UserId == current.UserId,
                    ct);

            if (conversation is null)
                return NotFound(new { message = "Conversation not found." });
        }
        else
        {
            conversation = new AiConversation
            {
                BusinessId = current.BusinessId,
                UserId = current.UserId,
                Title = messageText.Length > 100
                    ? messageText[..97] + "..."
                    : messageText
            };

            db.AiConversations.Add(conversation);
        }

        try
        {
            // Keep the existing response contract's financial summary fields.
            var financialSnapshot = await GetFinancialSnapshotAsync(ct);

            // Load recent conversation history for conversational continuity.
            var previousMessages = await db.AiMessages
                .Where(x =>
                    x.BusinessId == current.BusinessId &&
                    x.ConversationId == conversation.Id)
                .OrderByDescending(x => x.CreatedAtUtc)
                .Take(ConversationHistoryLimit)
                .OrderBy(x => x.CreatedAtUtc)
                .ToListAsync(ct);

            var chatMessages = new List<GroqChatMessage>
            {
                new()
                {
                    Role = "system",
                    Content = SystemPrompt
                }
            };

            chatMessages.AddRange(previousMessages.Select(x => new GroqChatMessage
            {
                Role = x.Role,
                Content = x.Content
            }));

            chatMessages.Add(new GroqChatMessage
            {
                Role = "user",
                Content = messageText
            });

            var executedTools = new List<object>();
            GroqChatResponse? response = null;

            var maxIterations = Math.Clamp(
                groqOptions.Value.MaxToolIterations,
                1,
                10);

            // Set Groq:EnableTools=false to test Groq without function calling.
            var toolsEnabled = configuration.GetValue<bool?>(
                "Groq:EnableTools") ?? true;

            IReadOnlyList<JsonObject>? toolDefinitions = toolsEnabled
                ? toolExecutor.GetToolDefinitions()
                : null;

            logger.LogInformation(
                "Starting Groq request. ToolsEnabled: {ToolsEnabled}, ToolCount: {ToolCount}, MessageCount: {MessageCount}, Model: {Model}",
                toolsEnabled,
                toolDefinitions?.Count ?? 0,
                chatMessages.Count,
                groqOptions.Value.Model);

            if (toolDefinitions is not null)
            {
                foreach (var tool in toolDefinitions)
                {
                    logger.LogInformation(
                        "Registered Groq tool: {ToolName}",
                        tool["function"]?["name"]?.GetValue<string>());
                }
            }

            // Execute the model's requested tools, within the configured limit.
            for (var iteration = 0; iteration < maxIterations; iteration++)
            {
                logger.LogInformation(
                    "Calling Groq. Iteration: {Iteration}/{MaxIterations}, Messages: {MessageCount}, Tools: {ToolCount}",
                    iteration + 1,
                    maxIterations,
                    chatMessages.Count,
                    toolDefinitions?.Count ?? 0);

                response = await groq.CompleteAsync(
                    chatMessages,
                    toolDefinitions,
                    ct);

                logger.LogInformation(
                    "Groq response received. Iteration: {Iteration}, FinishReason: {FinishReason}, ToolCalls: {ToolCallCount}, HasContent: {HasContent}",
                    iteration + 1,
                    response.FinishReason,
                    response.ToolCalls.Count,
                    !string.IsNullOrWhiteSpace(response.Content));

                if (response.ToolCalls.Count == 0)
                    break;

                // Tools should not be returned when they are disabled.
                if (!toolsEnabled)
                {
                    logger.LogWarning(
                        "Groq returned {ToolCallCount} tool calls although tools are disabled.",
                        response.ToolCalls.Count);

                    response.ToolCalls.Clear();
                    break;
                }

                // Preserve the assistant's tool-call message in the conversation
                // sent back to Groq.
                chatMessages.Add(new GroqChatMessage
                {
                    Role = "assistant",
                    Content = response.Content,
                    ToolCalls = response.ToolCalls
                });

                foreach (var toolCall in response.ToolCalls)
                {
                    logger.LogInformation(
                        "Executing Groq tool call. Tool: {ToolName}, ToolCallId: {ToolCallId}",
                        toolCall.Name,
                        toolCall.Id);

                    var toolResult = await ExecuteToolSafelyAsync(
                        toolCall,
                        ct);

                    executedTools.Add(new
                    {
                        tool = toolCall.Name,
                        result = toolResult
                    });

                    chatMessages.Add(new GroqChatMessage
                    {
                        Role = "tool",
                        ToolCallId = toolCall.Id,
                        Name = toolCall.Name,
                        Content = JsonSerializer.Serialize(toolResult)
                    });
                }
            }

            // If the model still requested tools after the configured limit,
            // ask it for a final answer without giving it further tool access.
            if (toolsEnabled &&
                response is not null &&
                response.ToolCalls.Count > 0)
            {
                logger.LogWarning(
                    "Groq reached the maximum tool execution limit of {MaxIterations}.",
                    maxIterations);

                chatMessages.Add(new GroqChatMessage
                {
                    Role = "system",
                    Content = "Tool execution limit reached. Answer using only the " +
                              "information already returned by the tools. Do not " +
                              "request or assume additional financial information."
                });

                logger.LogInformation(
                    "Requesting final Groq response without tools.");

                response = await groq.CompleteAsync(
                    chatMessages,
                    null,
                    ct);
            }

            var answer = response?.Content?.Trim();

            if (string.IsNullOrWhiteSpace(answer))
            {
                answer = "I couldn't generate a complete answer from the available " +
                         "records. Please try asking your question again.";
            }

            var userMessage = new AiMessage
            {
                BusinessId = current.BusinessId,
                ConversationId = conversation.Id,
                Role = "user",
                Content = messageText,
                Provider = ProviderName
            };

            var assistantMessage = new AiMessage
            {
                BusinessId = current.BusinessId,
                ConversationId = conversation.Id,
                Role = "assistant",
                Content = answer,
                Provider = ProviderName,
                ContextJson = JsonSerializer.Serialize(new
                {
                    executedTools
                })
            };

            db.AiMessages.Add(userMessage);
            db.AiMessages.Add(assistantMessage);

            conversation.UpdatedAtUtc = DateTime.UtcNow;

            await db.SaveChangesAsync(ct);

            logger.LogInformation(
                "Groq AI Advisor completed successfully. BusinessId: {BusinessId}, ConversationId: {ConversationId}, ExecutedTools: {ExecutedToolCount}",
                current.BusinessId,
                conversation.Id,
                executedTools.Count);

            return Ok(new AdvisorAnswerResponse(
                conversation.Id,
                ToMessage(userMessage),
                ToMessage(assistantMessage),
                financialSnapshot.TotalReceivables,
                financialSnapshot.TotalPayables,
                financialSnapshot.OverdueReceivables,
                financialSnapshot.UpcomingPayables,
                ProviderName));
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex)
        {
            logger.LogError(
                ex,
                "Groq AI Advisor failed for business {BusinessId} and conversation {ConversationId}.",
                current.BusinessId,
                conversation.Id);

            return Problem(
                title: "AI Advisor temporarily unavailable",
                detail: "We couldn't process your question right now. Please try again.",
                statusCode: StatusCodes.Status503ServiceUnavailable);
        }
    }

    private async Task<object> ExecuteToolSafelyAsync(
        GroqToolCall toolCall,
        CancellationToken ct)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(toolCall.Id) ||
                string.IsNullOrWhiteSpace(toolCall.Name))
            {
                return new
                {
                    success = false,
                    error = "Invalid tool call."
                };
            }

            var arguments = JsonNode.Parse(toolCall.Arguments) as JsonObject;

            if (arguments is null)
            {
                return new
                {
                    success = false,
                    error = "The tool arguments must be a JSON object."
                };
            }

            var result = await toolExecutor.ExecuteAsync(
                toolCall.Name,
                arguments,
                current.BusinessId,
                ct);

            return new
            {
                success = true,
                data = result
            };
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            throw;
        }
        catch (ArgumentException ex)
        {
            logger.LogWarning(
                ex,
                "Invalid arguments for AI Advisor tool {ToolName}.",
                toolCall.Name);

            return new
            {
                success = false,
                error = "The requested financial lookup had invalid arguments."
            };
        }
        catch (Exception ex)
        {
            logger.LogError(
                ex,
                "AI Advisor tool {ToolName} failed for business {BusinessId}.",
                toolCall.Name,
                current.BusinessId);

            return new
            {
                success = false,
                error = "The financial lookup could not be completed."
            };
        }
    }

    private async Task<FinancialSnapshot> GetFinancialSnapshotAsync(
        CancellationToken ct)
    {
        var now = DateTime.UtcNow;

        var debts = await db.DebtTransactions
            .Where(x =>
                x.BusinessId == current.BusinessId &&
                !x.IsReversed)
            .Include(x => x.Payments)
            .Include(x => x.Adjustments)
            .ToListAsync(ct);

        var openDebts = debts
            .Where(x => x.Outstanding() > 0m)
            .ToList();

        var receivables = openDebts
            .Where(x => x.Direction == DebtDirection.Receivable)
            .ToList();

        var payables = openDebts
            .Where(x => x.Direction == DebtDirection.Payable)
            .ToList();

        var overdueReceivables = receivables
            .Where(x => x.DueDateUtc.HasValue && x.DueDateUtc.Value < now)
            .ToList();

        var upcomingPayables = payables
            .Where(x =>
                x.DueDateUtc.HasValue &&
                x.DueDateUtc.Value >= now &&
                x.DueDateUtc.Value <= now.AddDays(7))
            .ToList();

        return new FinancialSnapshot(
            receivables.Sum(x => x.Outstanding()),
            payables.Sum(x => x.Outstanding()),
            overdueReceivables.Sum(x => x.Outstanding()),
            upcomingPayables.Sum(x => x.Outstanding()));
    }

    [HttpGet("conversations")]
    public async Task<ActionResult<IReadOnlyList<AdvisorConversationSummary>>> GetConversations(
        CancellationToken ct)
    {
        var conversations = await db.AiConversations
            .Where(x =>
                x.BusinessId == current.BusinessId &&
                x.UserId == current.UserId)
            .OrderByDescending(x => x.UpdatedAtUtc ?? x.CreatedAtUtc)
            .ToListAsync(ct);

        var ids = conversations.Select(x => x.Id).ToList();

        var counts = await db.AiMessages
            .Where(x =>
                x.BusinessId == current.BusinessId &&
                ids.Contains(x.ConversationId))
            .GroupBy(x => x.ConversationId)
            .Select(g => new
            {
                Id = g.Key,
                Count = g.Count()
            })
            .ToDictionaryAsync(x => x.Id, x => x.Count, ct);

        return Ok(conversations.Select(x =>
            new AdvisorConversationSummary(
                x.Id,
                x.Title,
                x.CreatedAtUtc,
                x.UpdatedAtUtc,
                counts.GetValueOrDefault(x.Id))).ToList());
    }

    [HttpGet("conversations/{id:guid}")]
    public async Task<ActionResult<AdvisorConversationResponse>> GetConversation(
        Guid id,
        CancellationToken ct)
    {
        var conversation = await db.AiConversations
            .Where(x =>
                x.Id == id &&
                x.BusinessId == current.BusinessId &&
                x.UserId == current.UserId)
            .Include(x => x.Messages)
            .SingleOrDefaultAsync(ct);

        if (conversation is null)
            return NotFound();

        return Ok(new AdvisorConversationResponse(
            conversation.Id,
            conversation.Title,
            conversation.CreatedAtUtc,
            conversation.Messages
                .OrderBy(x => x.CreatedAtUtc)
                .Select(ToMessage)
                .ToList()));
    }

    [HttpPost("conversations/{id:guid}/feedback")]
    public async Task<IActionResult> Feedback(
        Guid id,
        AdvisorFeedbackRequest request,
        CancellationToken ct)
    {
        var conversation = await db.AiConversations
            .SingleOrDefaultAsync(
                x => x.Id == id &&
                     x.BusinessId == current.BusinessId &&
                     x.UserId == current.UserId,
                ct);

        if (conversation is null)
            return NotFound();

        conversation.FeedbackRating = request.Rating;
        conversation.FeedbackComment = request.Comment?.Trim();
        conversation.UpdatedAtUtc = DateTime.UtcNow;

        await db.SaveChangesAsync(ct);

        return NoContent();
    }

    private static AdvisorMessageResponse ToMessage(AiMessage message)
    {
        return new AdvisorMessageResponse(
            message.Id,
            message.Role,
            message.Content,
            message.Provider,
            message.CreatedAtUtc);
    }

    private sealed record FinancialSnapshot(
        decimal TotalReceivables,
        decimal TotalPayables,
        decimal OverdueReceivables,
        decimal UpcomingPayables);
}
