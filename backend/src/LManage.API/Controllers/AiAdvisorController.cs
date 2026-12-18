using System.Text.Json;
using LManage.API.Helpers;
using LManage.Application.Abstractions;
using LManage.Application.Contracts;
using LManage.Domain.Entities;
using LManage.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LManage.API.Controllers;

/// <summary>
/// Provides grounded, deterministic financial guidance. This is an integration seam for an LLM provider;
/// it does not claim that a generative model is configured.
/// </summary>
[ApiController]
[Authorize]
[Route("api/ai-advisor")]
public sealed class AiAdvisorController(IAppDbContext db, ICurrentBusiness current) : ControllerBase
{
    private const string ProviderName = "RulesBasedAdvisor";

    [HttpPost("messages")]
    public async Task<ActionResult<AdvisorAnswerResponse>> Ask(AskAdvisorRequest request, CancellationToken ct)
    {
        AiConversation conversation;
        if (request.ConversationId.HasValue)
        {
            conversation = await db.AiConversations.SingleOrDefaultAsync(x => x.Id == request.ConversationId
                && x.BusinessId == current.BusinessId && x.UserId == current.UserId, ct);
            if (conversation is null) return NotFound(new { message = "Conversation not found." });
        }
        else
        {
            var title = request.Message.Trim();
            conversation = new AiConversation
            {
                BusinessId = current.BusinessId, UserId = current.UserId,
                Title = title.Length > 100 ? title[..97] + "..." : title
            };
            db.AiConversations.Add(conversation);
        }

        var userMessage = new AiMessage
        {
            BusinessId = current.BusinessId, ConversationId = conversation.Id,
            Role = "user", Content = request.Message.Trim(), Provider = ProviderName
        };
        db.AiMessages.Add(userMessage);

        var now = DateTime.UtcNow;
        var debts = await db.DebtTransactions.Where(x => x.BusinessId == current.BusinessId && !x.IsReversed)
            .Include(x => x.Payments).Include(x => x.Adjustments).ToListAsync(ct);
        var open = debts.Where(x => x.Outstanding() > 0m).ToList();
        var receivables = open.Where(x => x.Direction == DebtDirection.Receivable).ToList();
        var payables = open.Where(x => x.Direction == DebtDirection.Payable).ToList();
        var totalReceivables = receivables.Sum(x => x.Outstanding());
        var totalPayables = payables.Sum(x => x.Outstanding());
        var overdue = receivables.Where(x => x.DueDateUtc < now).ToList();
        var upcomingPayables = payables.Where(x => x.DueDateUtc >= now && x.DueDateUtc <= now.AddDays(7)).ToList();
        var upcomingAmount = upcomingPayables.Sum(x => x.Outstanding());
        var context = new
        {
            totalReceivables, totalPayables, overdueReceivables = overdue.Sum(x => x.Outstanding()),
            overdueCount = overdue.Count, upcomingSupplierPayments = upcomingAmount,
            upcomingSupplierPaymentCount = upcomingPayables.Count,
            cashBalance = (decimal?)null,
            overdueItems = overdue.OrderBy(x => x.DueDateUtc).Take(5)
                .Select(x => new { x.Id, x.CounterpartyNameSnapshot, x.Description, outstanding = x.Outstanding(), x.DueDateUtc }).ToList()
        };
        var answer = BuildAnswer(request.Message, context.totalReceivables, context.totalPayables,
            context.overdueReceivables, overdue.Count, overdue.OrderBy(x => x.DueDateUtc).Take(5).ToList(), upcomingAmount, upcomingPayables.Count);
        var assistantMessage = new AiMessage
        {
            BusinessId = current.BusinessId, ConversationId = conversation.Id,
            Role = "assistant", Content = answer, Provider = ProviderName,
            ContextJson = JsonSerializer.Serialize(context)
        };
        db.AiMessages.Add(assistantMessage);
        conversation.UpdatedAtUtc = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);

        return Ok(new AdvisorAnswerResponse(conversation.Id, ToMessage(userMessage), ToMessage(assistantMessage),
            totalReceivables, totalPayables, context.overdueReceivables, upcomingAmount, ProviderName));
    }

    [HttpGet("conversations")]
    public async Task<ActionResult<IReadOnlyList<AdvisorConversationSummary>>> GetConversations(CancellationToken ct)
    {
        var conversations = await db.AiConversations.Where(x => x.BusinessId == current.BusinessId && x.UserId == current.UserId)
            .OrderByDescending(x => x.UpdatedAtUtc ?? x.CreatedAtUtc).ToListAsync(ct);
        var ids = conversations.Select(x => x.Id).ToList();
        var counts = await db.AiMessages.Where(x => x.BusinessId == current.BusinessId && ids.Contains(x.ConversationId))
            .GroupBy(x => x.ConversationId).Select(g => new { Id = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Id, x => x.Count, ct);
        return Ok(conversations.Select(x => new AdvisorConversationSummary(x.Id, x.Title, x.CreatedAtUtc,
            x.UpdatedAtUtc, counts.GetValueOrDefault(x.Id))).ToList());
    }

    [HttpGet("conversations/{id:guid}")]
    public async Task<ActionResult<AdvisorConversationResponse>> GetConversation(Guid id, CancellationToken ct)
    {
        var conversation = await db.AiConversations.Where(x => x.Id == id && x.BusinessId == current.BusinessId && x.UserId == current.UserId)
            .Include(x => x.Messages).SingleOrDefaultAsync(ct);
        if (conversation is null) return NotFound();
        return Ok(new AdvisorConversationResponse(conversation.Id, conversation.Title, conversation.CreatedAtUtc,
            conversation.Messages.OrderBy(x => x.CreatedAtUtc).Select(ToMessage).ToList()));
    }

    [HttpPost("conversations/{id:guid}/feedback")]
    public async Task<IActionResult> Feedback(Guid id, AdvisorFeedbackRequest request, CancellationToken ct)
    {
        var conversation = await db.AiConversations.SingleOrDefaultAsync(x => x.Id == id
            && x.BusinessId == current.BusinessId && x.UserId == current.UserId, ct);
        if (conversation is null) return NotFound();
        conversation.FeedbackRating = request.Rating;
        conversation.FeedbackComment = request.Comment?.Trim();
        conversation.UpdatedAtUtc = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    private static string BuildAnswer(string prompt, decimal receivables, decimal payables,
        decimal overdue, int overdueCount, IReadOnlyList<DebtTransaction> overdueItems, decimal upcoming, int upcomingCount)
    {
        var q = prompt.ToLowerInvariant();
        if (q.Contains("overdue") || q.Contains("follow up") || q.Contains("follow-up"))
        {
            if (overdueItems.Count == 0) return "There are no overdue customer receivables in the records I checked.";
            var lines = overdueItems.Select(x => $"{x.CounterpartyNameSnapshot}: {x.Outstanding():N2} for {x.Description}, due {x.DueDateUtc:yyyy-MM-dd}");
            return $"There are {overdueCount} overdue customer receivable(s). The five oldest are shown below. Total overdue receivables are {overdue:N2}. Follow up on the oldest due dates first:\n" + string.Join("\n", lines);
        }
        if (q.Contains("customer") || q.Contains("receivable") || q.Contains("owe me") || q.Contains("owed to me"))
            return $"Your recorded outstanding customer receivables are {receivables:N2}. Overdue customer receivables total {overdue:N2}. This uses recorded credit and payment entries only.";
        if (q.Contains("supplier") || q.Contains("payable") || q.Contains("i owe") || q.Contains("owe suppliers"))
            return $"Your recorded outstanding supplier payables are {payables:N2}. {upcomingCount} supplier payment(s) totalling {upcoming:N2} are due within the next seven days. This answer uses recorded debt and payment entries; it does not include cash-on-hand or unrecorded obligations.";
        if (q.Contains("afford") || q.Contains("buy more") || q.Contains("purchase"))
            return $"Recorded customer receivables are {receivables:N2}, while supplier payables are {payables:N2}; {upcoming:N2} of supplier payments fall due within seven days. I cannot confirm affordability because LManage does not yet have a verified cash-on-hand balance or inventory valuation. Review expected customer collections and the upcoming supplier schedule before taking on more credit.";
        if (q.Contains("reserve") || q.Contains("cash"))
            return $"Based on recorded obligations, supplier payments of {upcoming:N2} are due in the next seven days. This is a useful minimum scheduled-obligation reference, not a complete cash reserve recommendation because cash-on-hand and operating expenses are not recorded here.";
        return $"Here is the current picture from your LManage records: customers owe {receivables:N2}; you owe suppliers {payables:N2}; overdue customer receivables total {overdue:N2}; and supplier payments of {upcoming:N2} are due within seven days. Ask about overdue customers, supplier obligations or payment priorities for a more focused breakdown.";
    }

    private static AdvisorMessageResponse ToMessage(AiMessage x) => new(x.Id, x.Role, x.Content, x.Provider, x.CreatedAtUtc);
}
