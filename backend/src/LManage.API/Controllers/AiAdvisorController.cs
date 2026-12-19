
using System.Text.Json;
using System.Text.Json.Nodes;
using LManage.API.Helpers;
using LManage.Application.Abstractions;
using LManage.Application.Contracts;
using LManage.Application.Features.AiAdvisor.Providers;
using LManage.Application.Features.AiAdvisor.Tools;
using LManage.Application.Features.AiAdvisor.Drafts;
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
    IAiTransactionDraftService draftService,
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
        11. Do not expose internal tool names, implementation details,
            database identifiers or technical errors to the user.
        12. You may help prepare transaction drafts when the appropriate
            preparation tool is available.
        13. Preparing a draft does not mean a transaction has been recorded.
        14. Never claim that a transaction has been recorded until the
            authenticated user explicitly confirms the draft.
        15. Never attempt to confirm, execute or bypass user confirmation
            for a financial transaction.
        16. If transaction details are missing or a customer or supplier
            cannot be uniquely identified, ask the user for clarification.
        17. For multiple transactions, prepare them together as one batch
            when the available tools support it.

        TRANSACTION RECORDING INSTRUCTIONS:

        - For customer credit, identify the customer using the customer lookup tool.
        - For supplier credit, identify the supplier using the supplier lookup tool.
        - Never guess a customer or supplier identity.
        - Never expose database IDs or selection tokens in user-facing messages.
        - Customer and supplier lookup results contain short-lived selection tokens;
          use those tokens only in the appropriate preparation tool arguments.
        - When multiple customers share a name, show their phone numbers and ask
          the user which phone number identifies the correct customer.
        - If the user replies with a phone number, search again using that phone
          number and proceed only when one matching customer is identified.
        - For customer debt details or credit-profile questions, if the lookup
          reports multiple customers with the same name, ask for the phone number
          and repeat the lookup with both customerName and phoneNumber.
        - If a customer has no phone number, do not prepare credit for that customer;
          ask the user to update the customer profile first.
        - If multiple matching suppliers are returned, ask the user to identify
          the correct one using the available details.
        - If no match is found, explain that the customer or supplier could not
          be found.
        - Customer credit must be recorded as a receivable.
        - Supplier credit must be recorded as a payable.
        - Ask for missing amounts, counterparties or descriptions before preparing
          a draft.
        - For multiple transactions, resolve all counterparties and prepare one
          batch containing all transactions.
        - After preparing a draft, show the user a clear summary of every
          transaction and ask them to confirm.
        - Never call a tool to confirm a transaction.
        - Only the user's explicit confirmation through the application can
          save the transactions.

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
            var existingConversation = await db.AiConversations
                .SingleOrDefaultAsync(
                    x => x.Id == request.ConversationId.Value
                         && x.BusinessId == current.BusinessId
                         && x.UserId == current.UserId,
                    ct);

            if (existingConversation is null)
            {
                return NotFound(new
                {
                    message = "Conversation not found."
                });
            }

            conversation = existingConversation;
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
            var financialSnapshot = await GetFinancialSnapshotAsync(ct);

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

                if (!toolsEnabled)
                {
                    logger.LogWarning(
                        "Groq returned {ToolCallCount} tool calls although tools are disabled.",
                        response.ToolCalls.Count);

                    response.ToolCalls.Clear();
                    break;
                }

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
                        conversation.Id,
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
        Guid conversationId,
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
                conversationId,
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

    [HttpGet("drafts/{draftId:guid}")]
    public async Task<IActionResult> GetTransactionDraft(
        Guid draftId,
        CancellationToken ct)
    {
        var draft = await draftService.GetAsync(draftId, ct);

        if (draft is null)
        {
            return NotFound(new
            {
                message = "Transaction draft not found."
            });
        }

        return Ok(draft);
    }

    [HttpPost("drafts/{draftId:guid}/confirm")]
    public async Task<IActionResult> ConfirmTransactionDraft(
        Guid draftId,
        CancellationToken ct)
    {
        try
        {
            var result = await draftService.ConfirmAsync(draftId, ct);

            if (result.Status == "Expired")
            {
                return Conflict(new
                {
                    message = "This transaction draft has expired.",
                    draft = result
                });
            }

            return Ok(new
            {
                message = "Transactions recorded successfully.",
                draft = result
            });
        }
        catch (InvalidOperationException ex)
        {
            return Conflict(new
            {
                message = ex.Message
            });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new
            {
                message = ex.Message
            });
        }
    }

    [HttpPost("drafts/{draftId:guid}/cancel")]
    public async Task<IActionResult> CancelTransactionDraft(
        Guid draftId,
        CancellationToken ct)
    {
        try
        {
            var result = await draftService.CancelAsync(draftId, ct);

            return Ok(new
            {
                message = "Transaction draft cancelled.",
                draft = result
            });
        }
        catch (InvalidOperationException ex)
        {
            return Conflict(new
            {
                message = ex.Message
            });
        }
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
            message.CreatedAtUtc,
            message.ContextJson);
    }

    private sealed record FinancialSnapshot(
        decimal TotalReceivables,
        decimal TotalPayables,
        decimal OverdueReceivables,
        decimal UpcomingPayables);
}
