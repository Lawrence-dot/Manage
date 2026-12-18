using System.Data;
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
[Route("api/repayment-plans")]
public sealed class RepaymentPlansController(IAppDbContext db, ICurrentBusiness current) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<RepaymentPlanResponse>>> GetAll(
        [FromQuery] RepaymentPlanStatus? status, CancellationToken ct)
    {
        var query = db.RepaymentPlans.Where(x => x.BusinessId == current.BusinessId);
        if (status.HasValue) query = query.Where(x => x.Status == status.Value);
        var plans = await query.Include(x => x.Installments).OrderByDescending(x => x.CreatedAtUtc).ToListAsync(ct);
        return Ok(plans.Select(ToResponse).ToList());
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<RepaymentPlanResponse>> GetById(Guid id, CancellationToken ct)
    {
        var plan = await db.RepaymentPlans.Where(x => x.BusinessId == current.BusinessId && x.Id == id)
            .Include(x => x.Installments).SingleOrDefaultAsync(ct);
        return plan is null ? NotFound() : Ok(ToResponse(plan));
    }

    [HttpPost]
    public async Task<ActionResult<RepaymentPlanResponse>> Create(CreateRepaymentPlanRequest request, CancellationToken ct)
    {
        if (request.FirstDueDateUtc == default)
            return BadRequest(new { message = "FirstDueDateUtc is required." });
        if (!Enum.IsDefined(request.Frequency))
            return BadRequest(new { message = "Unsupported repayment frequency." });

        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var debt = await db.DebtTransactions.Where(x => x.BusinessId == current.BusinessId && x.Id == request.DebtTransactionId && !x.IsReversed)
            .Include(x => x.Payments).Include(x => x.Adjustments).SingleOrDefaultAsync(ct);
        if (debt is null) return NotFound(new { message = "Debt transaction not found." });
        var outstanding = debt.Outstanding();
        if (outstanding <= 0m) return Conflict(new { message = "A repayment plan cannot be created for a fully paid debt." });
        var hasActivePlan = await db.RepaymentPlans.AnyAsync(x => x.BusinessId == current.BusinessId
            && x.DebtTransactionId == debt.Id && x.Status == RepaymentPlanStatus.Active, ct);
        if (hasActivePlan) return Conflict(new { message = "An active repayment plan already exists for this debt." });

        var firstDue = request.FirstDueDateUtc.ToUniversalTime();
        var plan = new RepaymentPlan
        {
            BusinessId = current.BusinessId,
            DebtTransactionId = debt.Id,
            CreatedByUserId = current.UserId,
            Title = request.Title.Trim(),
            Notes = request.Notes?.Trim(),
            PlannedAmount = outstanding,
            Frequency = request.Frequency,
            FirstDueDateUtc = firstDue
        };
        // Split in integer minor units so every installment is positive and the sum
        // exactly equals the debt, even for small balances and many installments.
        var totalMinorUnits = decimal.ToInt64(decimal.Round(outstanding * 100m, 0, MidpointRounding.AwayFromZero));
        if (totalMinorUnits < request.NumberOfInstallments)
            return BadRequest(new { message = "The outstanding amount is too small for the requested number of installments. Reduce the installment count." });
        var baseMinorUnits = totalMinorUnits / request.NumberOfInstallments;
        var remainderMinorUnits = totalMinorUnits % request.NumberOfInstallments;
        for (var index = 0; index < request.NumberOfInstallments; index++)
        {
            var installmentMinorUnits = baseMinorUnits + (index < remainderMinorUnits ? 1 : 0);
            var amount = installmentMinorUnits / 100m;
            plan.Installments.Add(new RepaymentInstallment
            {
                BusinessId = current.BusinessId,
                SequenceNumber = index + 1,
                DueDateUtc = AddFrequency(firstDue, request.Frequency, index),
                Amount = amount,
                PaidAmount = 0m,
                Status = InstallmentStatus.Pending
            });
        }
        db.RepaymentPlans.Add(plan);
        db.AuditLogs.Add(new AuditLog
        {
            BusinessId = current.BusinessId, UserId = current.UserId,
            EntityType = "RepaymentPlan", EntityId = plan.Id, Action = "Created",
            Description = $"Created a {request.NumberOfInstallments}-installment plan for debt {debt.Id}."
        });
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return CreatedAtAction(nameof(GetById), new { id = plan.Id }, ToResponse(plan));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<RepaymentPlanResponse>> Update(Guid id, UpdateRepaymentPlanRequest request, CancellationToken ct)
    {
        var plan = await db.RepaymentPlans.Where(x => x.BusinessId == current.BusinessId && x.Id == id)
            .Include(x => x.Installments).SingleOrDefaultAsync(ct);
        if (plan is null) return NotFound();
        if (plan.Status != RepaymentPlanStatus.Active) return Conflict(new { message = "Only active plans can be updated." });
        plan.Title = request.Title.Trim();
        plan.Notes = request.Notes?.Trim();
        plan.UpdatedAtUtc = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        return Ok(ToResponse(plan));
    }

    [HttpPost("{id:guid}/installments/{installmentId:guid}/payments")]
    public async Task<ActionResult<PaymentResponse>> PayInstallment(
        Guid id, Guid installmentId, RecordInstallmentPaymentRequest request, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var plan = await db.RepaymentPlans.Where(x => x.BusinessId == current.BusinessId && x.Id == id)
            .Include(x => x.Installments).SingleOrDefaultAsync(ct);
        if (plan is null) return NotFound(new { message = "Repayment plan not found." });
        if (plan.Status != RepaymentPlanStatus.Active) return Conflict(new { message = "This repayment plan is not active." });
        var installment = plan.Installments.SingleOrDefault(x => x.Id == installmentId);
        if (installment is null) return NotFound(new { message = "Installment not found." });
        var installmentOutstanding = installment.Amount - installment.PaidAmount;
        if (request.Amount > installmentOutstanding)
            return BadRequest(new { message = "Payment exceeds the installment balance.", installmentOutstanding });

        var debt = await db.DebtTransactions.Where(x => x.BusinessId == current.BusinessId && x.Id == plan.DebtTransactionId)
            .Include(x => x.Payments).Include(x => x.Adjustments).SingleOrDefaultAsync(ct);
        if (debt is null || debt.IsReversed) return Conflict(new { message = "The linked debt is unavailable." });
        if (request.Amount > debt.Outstanding())
            return BadRequest(new { message = "Payment exceeds the linked debt balance.", debtOutstanding = debt.Outstanding() });

        var payment = new Payment
        {
            BusinessId = current.BusinessId,
            DebtTransactionId = debt.Id,
            RepaymentInstallmentId = installment.Id,
            Amount = request.Amount,
            PaidAtUtc = request.PaidAtUtc?.ToUniversalTime() ?? DateTime.UtcNow,
            Reference = request.Reference?.Trim(),
            Notes = request.Notes?.Trim()
        };
        db.Payments.Add(payment);
        installment.PaidAmount += request.Amount;
        installment.Status = installment.PaidAmount >= installment.Amount ? InstallmentStatus.Paid : InstallmentStatus.PartiallyPaid;
        if (plan.Installments.All(x => x.PaidAmount >= x.Amount))
        {
            plan.Status = RepaymentPlanStatus.Completed;
            plan.CompletedAtUtc = DateTime.UtcNow;
        }
        db.AuditLogs.Add(new AuditLog
        {
            BusinessId = current.BusinessId, UserId = current.UserId,
            EntityType = "RepaymentInstallment", EntityId = installment.Id, Action = "PaymentRecorded",
            Description = $"Recorded installment payment of {request.Amount:N2}."
        });
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return Ok(DebtTransactionsController.ToPaymentResponse(payment));
    }

    [HttpPost("{id:guid}/cancel")]
    public async Task<IActionResult> Cancel(Guid id, CancellationToken ct)
    {
        var plan = await db.RepaymentPlans.Where(x => x.BusinessId == current.BusinessId && x.Id == id)
            .SingleOrDefaultAsync(ct);
        if (plan is null) return NotFound();
        if (plan.Status != RepaymentPlanStatus.Active) return Conflict(new { message = "Only active plans can be cancelled." });
        plan.Status = RepaymentPlanStatus.Cancelled;
        plan.UpdatedAtUtc = DateTime.UtcNow;
        db.AuditLogs.Add(new AuditLog
        {
            BusinessId = current.BusinessId, UserId = current.UserId,
            EntityType = "RepaymentPlan", EntityId = plan.Id, Action = "Cancelled", Description = "Repayment plan cancelled."
        });
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    private static DateTime AddFrequency(DateTime start, RepaymentFrequency frequency, int interval) => frequency switch
    {
        RepaymentFrequency.Weekly => start.AddDays(7 * interval),
        RepaymentFrequency.BiWeekly => start.AddDays(14 * interval),
        RepaymentFrequency.Monthly => start.AddMonths(interval),
        _ => throw new ArgumentOutOfRangeException(nameof(frequency))
    };

    private static RepaymentPlanResponse ToResponse(RepaymentPlan plan)
    {
        var paid = plan.Installments.Sum(x => x.PaidAmount);
        return new RepaymentPlanResponse(plan.Id, plan.DebtTransactionId, plan.Title, plan.PlannedAmount,
            paid, Math.Max(0m, plan.PlannedAmount - paid), plan.Frequency, plan.Status,
            plan.FirstDueDateUtc, plan.CreatedAtUtc,
            plan.Installments.OrderBy(x => x.SequenceNumber).Select(x => new RepaymentInstallmentResponse(
                x.Id, x.SequenceNumber, x.DueDateUtc, x.Amount, x.PaidAmount,
                Math.Max(0m, x.Amount - x.PaidAmount),
                x.PaidAmount >= x.Amount ? InstallmentStatus.Paid
                    : x.DueDateUtc < DateTime.UtcNow ? InstallmentStatus.Overdue : x.Status)).ToList());
    }
}
