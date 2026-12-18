using LManage.API.Helpers;
using LManage.Application.Abstractions;
using LManage.Application.Contracts;
using LManage.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LManage.API.Controllers;

[ApiController]
[Authorize]
[Route("api/dashboard")]
public sealed class DashboardController(IAppDbContext db, ICurrentBusiness current) : ControllerBase
{
    [HttpGet("summary")]
    public async Task<ActionResult<DashboardSummaryResponse>> GetSummary(CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var nextWeek = now.AddDays(7);
        var rows = await db.DebtTransactions.Where(x => x.BusinessId == current.BusinessId && !x.IsReversed)
            .Include(x => x.Payments).Include(x => x.Adjustments).ToListAsync(ct);
        var receivables = rows.Where(x => x.Direction == DebtDirection.Receivable && x.Outstanding() > 0m).ToList();
        var payables = rows.Where(x => x.Direction == DebtDirection.Payable && x.Outstanding() > 0m).ToList();
        var totalReceivables = receivables.Sum(x => x.Outstanding());
        var totalPayables = payables.Sum(x => x.Outstanding());
        var overdue = receivables.Where(x => x.DueDateUtc < now).Sum(x => x.Outstanding());
        var upcoming = payables.Where(x => x.DueDateUtc >= now && x.DueDateUtc <= nextWeek).Sum(x => x.Outstanding());
        return Ok(new DashboardSummaryResponse(totalReceivables, totalPayables, totalReceivables - totalPayables,
            overdue, upcoming, receivables.Count, payables.Count));
    }

    [HttpGet("recent-activity")]
    public async Task<ActionResult<IReadOnlyList<DashboardActivityItem>>> GetRecentActivity(
        [FromQuery] int take = 15, CancellationToken ct = default)
    {
        take = Math.Clamp(take, 1, 50);
        var debts = await db.DebtTransactions.Where(x => x.BusinessId == current.BusinessId)
            .OrderByDescending(x => x.CreatedAtUtc).Take(take)
            .Select(x => new { x.Id, x.Direction, x.CounterpartyNameSnapshot, x.Description, x.Amount, x.CreatedAtUtc, x.IsReversed })
            .ToListAsync(ct);
        var payments = await db.Payments.Where(x => x.BusinessId == current.BusinessId && !x.IsReversed)
            .Include(x => x.DebtTransaction).OrderByDescending(x => x.PaidAtUtc).Take(take).ToListAsync(ct);

        var items = debts.Select(x => new DashboardActivityItem(x.Id, "DebtCreated",
                x.Direction == DebtDirection.Receivable ? "Customer credit recorded" : "Supplier credit purchase",
                $"{x.CounterpartyNameSnapshot}: {x.Description}", x.Amount, x.CreatedAtUtc,
                x.IsReversed ? "Reversed" : "Recorded", x.Id))
            .Concat(payments.Select(x => new DashboardActivityItem(x.Id, "Payment",
                x.DebtTransaction.Direction == DebtDirection.Receivable ? "Customer payment received" : "Supplier payment made",
                $"{x.DebtTransaction.CounterpartyNameSnapshot}: {x.DebtTransaction.Description}", x.Amount,
                x.PaidAtUtc, "Recorded", x.DebtTransactionId)))
            .OrderByDescending(x => x.OccurredAtUtc).Take(take).ToList();
        return Ok(items);
    }

    [HttpGet("cash-flow")]
    public async Task<ActionResult<IReadOnlyList<DashboardCashFlowMonth>>> GetCashFlow([FromQuery] int months = 6, CancellationToken ct = default)
    {
        months = Math.Clamp(months, 1, 24);
        var now = DateTime.UtcNow;
        var start = new DateTime(now.Year, now.Month, 1, 0, 0, 0, DateTimeKind.Utc).AddMonths(-(months - 1));
        var debts = await db.DebtTransactions.Where(x => x.BusinessId == current.BusinessId && !x.IsReversed && x.TransactionDateUtc >= start)
            .ToListAsync(ct);
        var payments = await db.Payments.Where(x => x.BusinessId == current.BusinessId && !x.IsReversed && x.PaidAtUtc >= start)
            .Include(x => x.DebtTransaction).ToListAsync(ct);

        var result = new List<DashboardCashFlowMonth>();
        for (var i = 0; i < months; i++)
        {
            var month = start.AddMonths(i);
            var monthDebts = debts.Where(x => x.TransactionDateUtc.Year == month.Year && x.TransactionDateUtc.Month == month.Month).ToList();
            var monthPayments = payments.Where(x => x.PaidAtUtc.Year == month.Year && x.PaidAtUtc.Month == month.Month).ToList();
            result.Add(new DashboardCashFlowMonth(month.Year, month.Month, month.ToString("MMM yyyy"),
                monthPayments.Where(x => x.DebtTransaction.Direction == DebtDirection.Receivable).Sum(x => x.Amount),
                monthPayments.Where(x => x.DebtTransaction.Direction == DebtDirection.Payable).Sum(x => x.Amount),
                monthDebts.Where(x => x.Direction == DebtDirection.Receivable).Sum(x => x.Amount),
                monthDebts.Where(x => x.Direction == DebtDirection.Payable).Sum(x => x.Amount)));
        }
        return Ok(result);
    }

    [HttpGet("attention-items")]
    public async Task<ActionResult<IReadOnlyList<DashboardAttentionItem>>> GetAttentionItems(
        [FromQuery] int daysAhead = 7, CancellationToken ct = default)
    {
        daysAhead = Math.Clamp(daysAhead, 1, 60);
        var now = DateTime.UtcNow;
        var until = now.AddDays(daysAhead);
        var rows = await db.DebtTransactions.Where(x => x.BusinessId == current.BusinessId && !x.IsReversed)
            .Include(x => x.Payments).Include(x => x.Adjustments).ToListAsync(ct);
        var items = rows.Where(x => x.Outstanding() > 0m && x.DueDateUtc.HasValue
                && (x.DueDateUtc.Value < now || x.DueDateUtc.Value <= until))
            .OrderBy(x => x.DueDateUtc)
            .Select(x => new DashboardAttentionItem(x.Id, x.Direction.ToString(), x.CounterpartyNameSnapshot,
                x.Description, x.Outstanding(), x.DueDateUtc,
                x.DueDateUtc < now ? "Overdue" : "Upcoming"))
            .ToList();
        return Ok(items);
    }
}
