using System.Data;
using LManage.API.Helpers;
using LManage.Application.Abstractions;
using LManage.Application.Contracts;
using LManage.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LManage.API.Controllers;

[ApiController]
[Authorize]
[Route("api/payments")]
public sealed class PaymentsController(IAppDbContext db, ICurrentBusiness current) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<PagedResult<PaymentListItem>>> GetAll(
        [FromQuery] PagedQuery request, [FromQuery] bool includeReversed = false, CancellationToken ct = default)
    {
        if (request.FromUtc.HasValue && request.ToUtc.HasValue && request.FromUtc.Value > request.ToUtc.Value)
            return BadRequest(new { message = "FromUtc cannot be later than ToUtc." });
        var query = db.Payments.Where(x => x.BusinessId == current.BusinessId)
            .Include(x => x.DebtTransaction).AsQueryable();
        if (!includeReversed) query = query.Where(x => !x.IsReversed);
        if (request.FromUtc.HasValue) query = query.Where(x => x.PaidAtUtc >= request.FromUtc.Value);
        if (request.ToUtc.HasValue) query = query.Where(x => x.PaidAtUtc <= request.ToUtc.Value);
        var total = await query.CountAsync(ct);
        var payments = await query.OrderByDescending(x => x.PaidAtUtc)
            .Skip((request.Page - 1) * request.PageSize).Take(request.PageSize).ToListAsync(ct);
        var items = payments.Select(x => new PaymentListItem(x.Id, x.DebtTransactionId,
            x.DebtTransaction.CounterpartyNameSnapshot, x.DebtTransaction.Direction.ToString(), x.Amount,
            x.PaidAtUtc, x.Reference, x.Notes, x.IsReversed, x.ReversalReason)).ToList();
        return Ok(new PagedResult<PaymentListItem>(request.Page, request.PageSize, total,
            (int)Math.Ceiling(total / (double)request.PageSize), items));
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<PaymentListItem>> GetById(Guid id, CancellationToken ct)
    {
        var payment = await db.Payments.Where(x => x.BusinessId == current.BusinessId && x.Id == id)
            .Include(x => x.DebtTransaction).SingleOrDefaultAsync(ct);
        if (payment is null) return NotFound();
        return Ok(new PaymentListItem(payment.Id, payment.DebtTransactionId,
            payment.DebtTransaction.CounterpartyNameSnapshot, payment.DebtTransaction.Direction.ToString(),
            payment.Amount, payment.PaidAtUtc, payment.Reference, payment.Notes, payment.IsReversed, payment.ReversalReason));
    }

    [HttpPost("{id:guid}/reverse")]
    public async Task<IActionResult> Reverse(Guid id, ReverseFinancialRecordRequest request, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var payment = await db.Payments.Where(x => x.BusinessId == current.BusinessId && x.Id == id)
            .Include(x => x.RepaymentInstallment).ThenInclude(x => x!.Payments).SingleOrDefaultAsync(ct);
        if (payment is null) return NotFound();
        if (payment.IsReversed) return Conflict(new { message = "This payment has already been reversed." });

        payment.IsReversed = true;
        payment.ReversedAtUtc = DateTime.UtcNow;
        payment.ReversalReason = request.Reason.Trim();
        if (payment.RepaymentInstallment is not null)
        {
            var installment = payment.RepaymentInstallment;
            installment.PaidAmount = installment.Payments.Where(x => !x.IsReversed).Sum(x => x.Amount);
            installment.Status = installment.PaidAmount >= installment.Amount
                ? LManage.Domain.Enums.InstallmentStatus.Paid
                : installment.PaidAmount > 0m
                    ? LManage.Domain.Enums.InstallmentStatus.PartiallyPaid
                    : installment.DueDateUtc < DateTime.UtcNow
                        ? LManage.Domain.Enums.InstallmentStatus.Overdue
                        : LManage.Domain.Enums.InstallmentStatus.Pending;
            var plan = await db.RepaymentPlans.Where(x => x.Id == installment.RepaymentPlanId
                    && x.BusinessId == current.BusinessId).Include(x => x.Installments).SingleOrDefaultAsync(ct);
            if (plan is not null && plan.Status != LManage.Domain.Enums.RepaymentPlanStatus.Cancelled)
            {
                var allPaid = plan.Installments.All(x => x.PaidAmount >= x.Amount);
                plan.Status = allPaid
                    ? LManage.Domain.Enums.RepaymentPlanStatus.Completed
                    : LManage.Domain.Enums.RepaymentPlanStatus.Active;
                plan.CompletedAtUtc = allPaid ? plan.CompletedAtUtc ?? DateTime.UtcNow : null;
            }
        }
        db.AuditLogs.Add(new AuditLog
        {
            BusinessId = current.BusinessId, UserId = current.UserId,
            EntityType = "Payment", EntityId = payment.Id, Action = "Reversed", Description = request.Reason.Trim()
        });
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return NoContent();
    }
}
