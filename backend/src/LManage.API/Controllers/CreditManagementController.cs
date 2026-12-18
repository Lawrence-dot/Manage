using LManage.API.Helpers;
using LManage.Application.Abstractions;
using LManage.Application.Contracts;
using LManage.Domain.Entities;
using LManage.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LManage.API.Controllers;

[ApiController]
[Authorize]
[Route("api")]
public sealed class CreditManagementController(IAppDbContext db, ICurrentBusiness current) : ControllerBase
{
    [HttpGet("credit-management/overview")]
    public async Task<ActionResult<CreditOverviewResponse>> GetOverview(CancellationToken ct)
    {
        var customers = await db.Customers.Where(x => x.BusinessId == current.BusinessId)
            .Include(x => x.DebtTransactions).ThenInclude(x => x.Payments)
            .Include(x => x.DebtTransactions).ThenInclude(x => x.Adjustments)
            .ToListAsync(ct);
        var ids = customers.Select(x => x.Id).ToList();
        var latestScores = await db.CreditScoreHistories.Where(x => x.BusinessId == current.BusinessId && ids.Contains(x.CustomerId))
            .GroupBy(x => x.CustomerId).Select(g => g.OrderByDescending(x => x.CreatedAtUtc).First())
            .ToDictionaryAsync(x => x.CustomerId, ct);

        var items = customers.Select(customer =>
        {
            var outstanding = customer.DebtTransactions.Where(x => !x.IsReversed && x.Direction == DebtDirection.Receivable).Sum(x => x.Outstanding());
            var limit = customer.CreditLimit;
            decimal? available = limit.HasValue ? Math.Max(0m, limit.Value - outstanding) : null;
            decimal? utilization = limit.GetValueOrDefault() > 0m
                ? Math.Round(outstanding / limit!.Value * 100m, 2)
                : null;
            latestScores.TryGetValue(customer.Id, out var score);
            return new CustomerCreditOverviewItem(customer.Id, customer.Name, limit, outstanding, available,
                utilization, score?.Score, score?.Grade ?? "NotCalculated");
        }).ToList();

        var customersWithLimit = items.Where(x => x.CreditLimit.HasValue).ToList();
        return Ok(new CreditOverviewResponse(
            customers.Sum(x => x.DebtTransactions.Where(t => !t.IsReversed && t.Direction == DebtDirection.Receivable).Sum(t => t.AdjustedPrincipal())),
            items.Sum(x => x.OutstandingBalance), customersWithLimit.Sum(x => x.AvailableCredit.GetValueOrDefault()),
            customersWithLimit.Count, customersWithLimit.Count(x => x.UtilizationPercent.GetValueOrDefault() >= 80m && x.UtilizationPercent.GetValueOrDefault() <= 100m),
            customersWithLimit.Count(x => x.UtilizationPercent.GetValueOrDefault() > 100m), items));
    }

    [HttpPut("customers/{id:guid}/credit-limit")]
    public async Task<IActionResult> UpdateCreditLimit(Guid id, CreditLimitUpdateRequest request, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct);
        var customer = await db.Customers.Where(x => x.BusinessId == current.BusinessId && x.Id == id)
            .Include(x => x.DebtTransactions).ThenInclude(x => x.Payments)
            .Include(x => x.DebtTransactions).ThenInclude(x => x.Adjustments)
            .SingleOrDefaultAsync(ct);
        if (customer is null) return NotFound();
        if (customer.ProfileType != ProfileType.Permanent)
            return BadRequest(new { message = "Convert this one-time customer to a permanent profile before setting a credit limit." });

        var outstanding = customer.DebtTransactions.Where(x => !x.IsReversed && x.Direction == DebtDirection.Receivable).Sum(x => x.Outstanding());
        if (request.NewCreditLimit.HasValue && request.NewCreditLimit.Value < outstanding)
            return BadRequest(new { message = "The credit limit cannot be lower than the customer's current outstanding balance.", outstandingBalance = outstanding });

        var previous = customer.CreditLimit;
        if (previous == request.NewCreditLimit)
        {
            await transaction.CommitAsync(ct);
            return Ok(new { message = "The credit limit is unchanged.", creditLimit = customer.CreditLimit });
        }

        customer.CreditLimit = request.NewCreditLimit;
        customer.UpdatedAtUtc = DateTime.UtcNow;
        db.CreditLimitHistories.Add(new CreditLimitHistory
        {
            BusinessId = current.BusinessId, CustomerId = id, PreviousLimit = previous,
            NewLimit = request.NewCreditLimit, Reason = request.Reason?.Trim(), ChangedByUserId = current.UserId
        });
        db.AuditLogs.Add(new AuditLog
        {
            BusinessId = current.BusinessId, UserId = current.UserId, EntityType = "Customer",
            EntityId = customer.Id, Action = "CreditLimitChanged",
            Description = $"Credit limit changed from {previous?.ToString("N2") ?? "not set"} to {request.NewCreditLimit?.ToString("N2") ?? "unlimited"}."
        });
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return Ok(new { customerId = customer.Id, previousCreditLimit = previous, creditLimit = customer.CreditLimit,
            availableCredit = request.NewCreditLimit.HasValue ? Math.Max(0m, request.NewCreditLimit.Value - outstanding) : (decimal?)null,
            outstandingBalance = outstanding });
    }

    [HttpGet("customers/{id:guid}/credit-limit/history")]
    public async Task<ActionResult<IReadOnlyList<CreditLimitHistoryItem>>> GetCreditLimitHistory(Guid id, CancellationToken ct)
    {
        var exists = await db.Customers.AnyAsync(x => x.BusinessId == current.BusinessId && x.Id == id, ct);
        if (!exists) return NotFound();
        var history = await db.CreditLimitHistories.Where(x => x.BusinessId == current.BusinessId && x.CustomerId == id)
            .OrderByDescending(x => x.CreatedAtUtc).ToListAsync(ct);
        return Ok(history.Select(x => new CreditLimitHistoryItem(x.Id, x.PreviousLimit, x.NewLimit,
            x.Reason, x.ChangedByUserId, x.CreatedAtUtc)).ToList());
    }

    [HttpGet("customers/{id:guid}/credit-score")]
    public async Task<ActionResult<CustomerCreditScoreResponse>> GetCreditScore(Guid id, CancellationToken ct)
    {
        var result = await CalculateScoreAsync(id, ct);
        return result is null ? NotFound() : Ok(result);
    }

    [HttpPost("customers/{id:guid}/credit-score/recalculate")]
    public async Task<ActionResult<CustomerCreditScoreResponse>> RecalculateCreditScore(Guid id, CancellationToken ct)
    {
        var result = await CalculateScoreAsync(id, ct);
        if (result is null) return NotFound();
        if (!result.IsAvailable) return Ok(result);

        var snapshot = new CreditScoreHistory
        {
            BusinessId = current.BusinessId, CustomerId = id, Score = result.Score!.Value, Grade = result.Grade,
            TimelinessFactor = result.TimelinessFactor!.Value,
            PaymentConsistencyFactor = result.PaymentConsistencyFactor!.Value,
            CreditUtilizationFactor = result.CreditUtilizationFactor!.Value,
            RepaymentPlanCompletionFactor = result.RepaymentPlanCompletionFactor!.Value,
            TransactionsEvaluated = result.TransactionsEvaluated, Explanation = result.Explanation
        };
        db.CreditScoreHistories.Add(snapshot);
        await db.SaveChangesAsync(ct);
        return Ok(result with { CalculatedAtUtc = snapshot.CreatedAtUtc });
    }

    [HttpGet("customers/{id:guid}/credit-score/history")]
    public async Task<ActionResult<IReadOnlyList<CustomerCreditScoreResponse>>> GetCreditScoreHistory(Guid id, CancellationToken ct)
    {
        var customer = await db.Customers.AsNoTracking().Where(x => x.BusinessId == current.BusinessId && x.Id == id)
            .Select(x => new { x.Id, x.Name, x.CreditLimit }).SingleOrDefaultAsync(ct);
        if (customer is null) return NotFound();
        var outstanding = await db.DebtTransactions.Where(x => x.BusinessId == current.BusinessId && x.CustomerId == id && !x.IsReversed)
            .Include(x => x.Payments).Include(x => x.Adjustments).ToListAsync(ct);
        var balance = outstanding.Where(x => x.Direction == DebtDirection.Receivable).Sum(x => x.Outstanding());
        var history = await db.CreditScoreHistories.Where(x => x.BusinessId == current.BusinessId && x.CustomerId == id)
            .OrderByDescending(x => x.CreatedAtUtc).ToListAsync(ct);
        return Ok(history.Select(x => new CustomerCreditScoreResponse(id, customer.Name, true, x.Score, x.Grade,
            x.TimelinessFactor, x.PaymentConsistencyFactor, x.CreditUtilizationFactor,
            x.RepaymentPlanCompletionFactor, x.TransactionsEvaluated, balance, customer.CreditLimit,
            x.Explanation, x.CreatedAtUtc)).ToList());
    }

    private async Task<CustomerCreditScoreResponse?> CalculateScoreAsync(Guid customerId, CancellationToken ct)
    {
        var customer = await db.Customers.Where(x => x.BusinessId == current.BusinessId && x.Id == customerId)
            .Include(x => x.DebtTransactions).ThenInclude(x => x.Payments)
            .Include(x => x.DebtTransactions).ThenInclude(x => x.Adjustments)
            .SingleOrDefaultAsync(ct);
        if (customer is null) return null;
        if (customer.ProfileType != ProfileType.Permanent)
            return new CustomerCreditScoreResponse(customer.Id, customer.Name, false, null, "NotEligible",
                null, null, null, null, 0, 0m, customer.CreditLimit,
                "Convert this one-time customer to a permanent profile before evaluating credit behaviour.", null);

        var transactions = customer.DebtTransactions.Where(x => !x.IsReversed && x.Direction == DebtDirection.Receivable).ToList();
        var outstanding = transactions.Sum(x => x.Outstanding());
        if (transactions.Count < 3)
            return new CustomerCreditScoreResponse(customer.Id, customer.Name, false, null, "InsufficientHistory",
                null, null, null, null, transactions.Count, outstanding, customer.CreditLimit,
                "At least three customer credit transactions are required before a score is calculated.", null);

        var mature = transactions.Where(x => x.DueDateUtc.HasValue && x.DueDateUtc.Value <= DateTime.UtcNow).ToList();
        var timely = mature.Count == 0 ? 50m : mature.Count(x =>
        {
            var activePayments = x.Payments.Where(p => !p.IsReversed).ToList();
            var balance = x.Outstanding();
            if (balance > 0m) return false;
            return activePayments.Count > 0 && activePayments.Max(p => p.PaidAtUtc) <= x.DueDateUtc!.Value;
        }) * 100m / mature.Count;
        var consistency = transactions.Count(x => x.Payments.Any(p => !p.IsReversed)) * 100m / transactions.Count;
        var utilization = customer.CreditLimit.GetValueOrDefault() > 0m
            ? Math.Max(0m, 100m - Math.Min(100m, outstanding / customer.CreditLimit!.Value * 100m))
            : 50m;

        var debtIds = transactions.Select(x => x.Id).ToList();
        var installments = await db.RepaymentInstallments.Where(x => x.BusinessId == current.BusinessId
                && x.RepaymentPlan != null
                && x.RepaymentPlan.Status != RepaymentPlanStatus.Cancelled
                && debtIds.Contains(x.RepaymentPlan.DebtTransactionId))
            .ToListAsync(ct);
        var planCompletion = installments.Count == 0 ? 50m
            : installments.Count(x => x.Status == InstallmentStatus.Paid) * 100m / installments.Count;
        var score = (int)Math.Round(timely * .40m + consistency * .25m + utilization * .20m + planCompletion * .15m,
            MidpointRounding.AwayFromZero);
        var grade = score >= 85 ? "Excellent" : score >= 70 ? "Good" : score >= 50 ? "Fair" : "NeedsAttention";
        var explanation = $"Score based on {transactions.Count} receivable transactions. Timeliness contributes 40%, payment consistency 25%, credit utilization 20%, and repayment-plan completion 15%. "
            + (mature.Count == 0 ? "No matured due-date records exist yet, so timeliness is neutral. " : $"Timeliness was evaluated across {mature.Count} matured transactions. ")
            + (customer.CreditLimit.HasValue ? "Credit utilization uses the current business-set credit limit. " : "No credit limit is configured, so utilization is neutral. ")
            + (installments.Count == 0 ? "No repayment-plan installments exist, so that factor is neutral. " : $"Repayment-plan completion was evaluated across {installments.Count} installments. ")
            + "This is a private business-specific indicator, not an official credit-bureau score.";

        return new CustomerCreditScoreResponse(customer.Id, customer.Name, true, score, grade,
            Math.Round(timely, 2), Math.Round(consistency, 2), Math.Round(utilization, 2),
            Math.Round(planCompletion, 2), transactions.Count, outstanding, customer.CreditLimit,
            explanation, DateTime.UtcNow);
    }
}
