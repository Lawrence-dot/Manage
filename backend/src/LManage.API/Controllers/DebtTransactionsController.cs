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
[Route("api/debt-transactions")]
public sealed class DebtTransactionsController(IAppDbContext db, ICurrentBusiness current) : ControllerBase
{
    [HttpGet("receivables")]
    public Task<ActionResult<IReadOnlyList<DebtTransactionResponse>>> GetReceivables(CancellationToken ct)
        => GetByDirection(DebtDirection.Receivable, ct);

    [HttpGet("payables")]
    public Task<ActionResult<IReadOnlyList<DebtTransactionResponse>>> GetPayables(CancellationToken ct)
        => GetByDirection(DebtDirection.Payable, ct);

    [HttpGet("receivables/paged")]
    public Task<ActionResult<DebtTransactionListResponse>> GetReceivablesPaged(
        [FromQuery] DebtTransactionListQuery request,
        CancellationToken ct)
        => GetDebtTransactions(DebtDirection.Receivable, request, ct);

    [HttpGet("payables/paged")]
    public Task<ActionResult<DebtTransactionListResponse>> GetPayablesPaged(
        [FromQuery] DebtTransactionListQuery request,
        CancellationToken ct)
        => GetDebtTransactions(DebtDirection.Payable, request, ct);

    [HttpPost("receivables")]
    public Task<ActionResult<DebtTransactionResponse>> CreateReceivable(
        CreateDebtTransactionRequest request,
        CancellationToken ct)
        => CreateAsync(DebtDirection.Receivable, request, ct);

    [HttpPost("payables")]
    public Task<ActionResult<DebtTransactionResponse>> CreatePayable(
        CreateDebtTransactionRequest request,
        CancellationToken ct)
        => CreateAsync(DebtDirection.Payable, request, ct);

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<DebtTransactionDetailResponse>> GetById(Guid id, CancellationToken ct)
    {
        var debt = await LoadDebt(id, ct);
        if (debt is null) return NotFound();

        var paidAmount = debt.PaidAmount();
        var remainingAmount = debt.Outstanding();
        var adjustedAmount = debt.AdjustedPrincipal();

        var payments = debt.Payments
            .OrderByDescending(x => x.PaidAtUtc)
            .Select(x => new TransactionHistoryPayment(
                x.Id, x.Amount, x.PaidAtUtc, x.Reference, x.Notes, x.IsReversed, x.ReversalReason))
            .ToList();

        var adjustments = debt.Adjustments
            .OrderByDescending(x => x.CreatedAtUtc)
            .Select(x => new DebtAdjustmentDetailResponse(
                x.Id, x.Direction, x.Amount, x.Reason, x.CreatedAtUtc, x.IsReversed, x.ReversedAtUtc, x.ReversalReason))
            .ToList();

        var profileType = debt.Customer?.ProfileType ?? debt.Supplier?.ProfileType ?? ProfileType.OneTime;

        return Ok(new DebtTransactionDetailResponse(
            debt.Id,
            debt.Direction,
            debt.CustomerId,
            debt.SupplierId,
            debt.CounterpartyNameSnapshot,
            profileType,
            debt.Amount,
            adjustedAmount,
            paidAmount,
            remainingAmount,
            debt.Description,
            debt.TransactionDateUtc,
            debt.DueDateUtc,
            debt.PaymentStatus(),
            debt.IsReversed,
            debt.ReversedAtUtc,
            debt.ReversalReason,
            debt.CreatedAtUtc,
            debt.UpdatedAtUtc,
            payments,
            adjustments));
    }

    [HttpPost("{id:guid}/payments")]
    public async Task<ActionResult<PaymentResponse>> RecordPayment(
        Guid id,
        RecordPaymentRequest request,
        CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);

        var debt = await db.DebtTransactions
            .Where(x => x.BusinessId == current.BusinessId && x.Id == id)
            .Include(x => x.Payments)
            .Include(x => x.Adjustments)
            .SingleOrDefaultAsync(ct);

        if (debt is null) return NotFound();
        if (debt.IsReversed) return Conflict(new { message = "Payments cannot be recorded against a reversed transaction." });

        var hasActivePlan = await db.RepaymentPlans.AnyAsync(x =>
            x.BusinessId == current.BusinessId &&
            x.DebtTransactionId == debt.Id &&
            x.Status == RepaymentPlanStatus.Active, ct);

        if (hasActivePlan)
            return Conflict(new { message = "This debt has an active repayment plan. Record the payment against a specific installment, or cancel the plan before recording an unallocated payment." });

        var outstanding = debt.Outstanding();
        if (request.Amount > outstanding)
            return BadRequest(new { message = $"Payment exceeds the outstanding balance of {outstanding:N2}.", outstandingBalance = outstanding });

        var payment = new Payment
        {
            BusinessId = current.BusinessId,
            DebtTransactionId = debt.Id,
            Amount = request.Amount,
            PaidAtUtc = request.PaidAtUtc?.ToUniversalTime() ?? DateTime.UtcNow,
            Reference = request.Reference?.Trim(),
            Notes = request.Notes?.Trim()
        };

        db.Payments.Add(payment);
        db.AuditLogs.Add(CreateAudit("Payment", payment.Id, "Created", $"Recorded payment of {payment.Amount:N2} for debt {debt.Id}."));
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);

        return Ok(ToPaymentResponse(payment));
    }

    [HttpPost("{id:guid}/adjustments")]
    public async Task<ActionResult<DebtAdjustmentResponse>> AddAdjustment(
        Guid id,
        DebtAdjustmentRequest request,
        CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);

        var debt = await db.DebtTransactions
            .Where(x => x.BusinessId == current.BusinessId && x.Id == id)
            .Include(x => x.Payments)
            .Include(x => x.Adjustments)
            .SingleOrDefaultAsync(ct);

        if (debt is null) return NotFound();
        if (debt.IsReversed) return Conflict(new { message = "A reversed transaction cannot be adjusted." });
        if (!Enum.IsDefined(request.Direction)) return BadRequest(new { message = "Unsupported adjustment direction." });

        var hasActivePlan = await db.RepaymentPlans.AnyAsync(x =>
            x.BusinessId == current.BusinessId &&
            x.DebtTransactionId == debt.Id &&
            x.Status == RepaymentPlanStatus.Active, ct);

        if (hasActivePlan)
            return Conflict(new { message = "Cancel the active repayment plan before adjusting the debt principal." });

        var newPrincipal = debt.AdjustedPrincipal() +
            (request.Direction == AdjustmentDirection.IncreasePrincipal ? request.Amount : -request.Amount);

        if (newPrincipal < debt.PaidAmount())
            return BadRequest(new { message = "The adjusted principal cannot be lower than payments already recorded." });
        if (newPrincipal <= 0m)
            return BadRequest(new { message = "The adjusted principal must remain greater than zero. Reverse the transaction if it should be voided." });

        var adjustment = new DebtAdjustment
        {
            BusinessId = current.BusinessId,
            DebtTransactionId = debt.Id,
            Direction = request.Direction,
            Amount = request.Amount,
            Reason = request.Reason.Trim(),
            CreatedByUserId = current.UserId
        };

        db.DebtAdjustments.Add(adjustment);
        db.AuditLogs.Add(CreateAudit("DebtTransaction", debt.Id, "Adjusted", $"{request.Direction}: {request.Amount:N2}. Reason: {request.Reason.Trim()}"));
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);

        return Ok(new DebtAdjustmentResponse(
            adjustment.Id, debt.Id, adjustment.Direction,
            adjustment.Amount, adjustment.Reason, adjustment.CreatedAtUtc, adjustment.IsReversed));
    }

    [HttpPost("{id:guid}/adjustments/{adjustmentId:guid}/reverse")]
    public async Task<IActionResult> ReverseAdjustment(
        Guid id,
        Guid adjustmentId,
        ReverseFinancialRecordRequest request,
        CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);

        var debt = await db.DebtTransactions
            .Where(x => x.BusinessId == current.BusinessId && x.Id == id)
            .Include(x => x.Payments)
            .Include(x => x.Adjustments)
            .SingleOrDefaultAsync(ct);

        if (debt is null) return NotFound();
        if (debt.IsReversed) return Conflict(new { message = "A reversed transaction cannot have an adjustment reversed." });

        var adjustment = debt.Adjustments.SingleOrDefault(x => x.Id == adjustmentId);
        if (adjustment is null) return NotFound(new { message = "Adjustment not found." });
        if (adjustment.IsReversed) return Conflict(new { message = "This adjustment has already been reversed." });

        var hasActivePlan = await db.RepaymentPlans.AnyAsync(x =>
            x.BusinessId == current.BusinessId &&
            x.DebtTransactionId == debt.Id &&
            x.Status == RepaymentPlanStatus.Active, ct);

        if (hasActivePlan)
            return Conflict(new { message = "Cancel the active repayment plan before reversing a principal adjustment." });

        var resultingPrincipal = debt.AdjustedPrincipal() +
            (adjustment.Direction == AdjustmentDirection.IncreasePrincipal ? -adjustment.Amount : adjustment.Amount);

        if (resultingPrincipal <= 0m || resultingPrincipal < debt.PaidAmount())
            return Conflict(new { message = "Reversing this adjustment would make the principal invalid or lower than payments already recorded." });

        adjustment.IsReversed = true;
        adjustment.ReversedAtUtc = DateTime.UtcNow;
        adjustment.ReversalReason = request.Reason.Trim();
        db.AuditLogs.Add(CreateAudit("DebtAdjustment", adjustment.Id, "Reversed", request.Reason.Trim()));
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);

        return NoContent();
    }

    [HttpPost("{id:guid}/reverse")]
    public async Task<IActionResult> ReverseTransaction(
        Guid id,
        ReverseFinancialRecordRequest request,
        CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);

        var debt = await db.DebtTransactions
            .Where(x => x.BusinessId == current.BusinessId && x.Id == id)
            .Include(x => x.Payments)
            .SingleOrDefaultAsync(ct);

        if (debt is null) return NotFound();
        if (debt.IsReversed) return Conflict(new { message = "This transaction has already been reversed." });
        if (debt.Payments.Any(x => !x.IsReversed))
            return Conflict(new { message = "Reverse or reconcile all active payments before reversing this transaction." });

        var hasActivePlan = await db.RepaymentPlans.AnyAsync(x =>
            x.BusinessId == current.BusinessId &&
            x.DebtTransactionId == debt.Id &&
            x.Status == RepaymentPlanStatus.Active, ct);

        if (hasActivePlan)
            return Conflict(new { message = "Cancel the active repayment plan before reversing this transaction." });

        debt.IsReversed = true;
        debt.ReversedAtUtc = DateTime.UtcNow;
        debt.ReversalReason = request.Reason.Trim();
        debt.ReversedByUserId = current.UserId;
        debt.UpdatedAtUtc = DateTime.UtcNow;
        db.AuditLogs.Add(CreateAudit("DebtTransaction", debt.Id, "Reversed", request.Reason.Trim()));
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);

        return NoContent();
    }

    private async Task<ActionResult<IReadOnlyList<DebtTransactionResponse>>> GetByDirection(
        DebtDirection direction,
        CancellationToken ct)
    {
        var records = await db.DebtTransactions
            .Where(x => x.BusinessId == current.BusinessId && x.Direction == direction)
            .Include(x => x.Customer)
            .Include(x => x.Supplier)
            .Include(x => x.Payments)
            .Include(x => x.Adjustments)
            .OrderByDescending(x => x.TransactionDateUtc)
            .ToListAsync(ct);

        return Ok(records.Select(ToResponse).ToList());
    }

    private async Task<ActionResult<DebtTransactionListResponse>> GetDebtTransactions(
        DebtDirection direction,
        DebtTransactionListQuery request,
        CancellationToken ct)
    {
        if (request.Page < 1)
            return BadRequest("Page must be greater than zero.");

        if (request.PageSize is < 1 or > 100)
            return BadRequest("PageSize must be between 1 and 100.");

        if (request.FromUtc.HasValue && request.ToUtc.HasValue && request.FromUtc.Value > request.ToUtc.Value)
            return BadRequest("FromUtc cannot be later than ToUtc.");

        var hasPeriod = request.FromUtc.HasValue || request.ToUtc.HasValue;

        var dateField = string.IsNullOrWhiteSpace(request.DateField)
            ? (hasPeriod ? "activity" : "created")
            : request.DateField.Trim().ToLowerInvariant();

        if (dateField is not ("created" or "activity" or "due"))
            return BadRequest("DateField must be created, activity, or due.");

        var status = request.Status.Trim().ToLowerInvariant();
        if (status is not ("open" or "paid" or "overdue" or "partial" or "all"))
            return BadRequest("Status must be open, paid, overdue, partial, or all.");

        if (request.Sort is not ("dueDate" or "amount" or "createdAt" or "remaining"))
            return BadRequest("Sort must be dueDate, amount, createdAt, or remaining.");

        var sortDirection = request.SortDirection.ToLowerInvariant();
        if (sortDirection is not ("asc" or "desc"))
            return BadRequest("SortDirection must be asc or desc.");

        var query = db.DebtTransactions
            .AsNoTracking()
            .Where(x =>
                x.BusinessId == current.BusinessId &&
                x.Direction == direction &&
                !x.IsReversed);

        if (dateField == "created")
        {
            if (request.FromUtc.HasValue)
                query = query.Where(x => x.TransactionDateUtc >= request.FromUtc.Value);
            if (request.ToUtc.HasValue)
                query = query.Where(x => x.TransactionDateUtc <= request.ToUtc.Value);
        }
        else if (dateField == "due")
        {
            if (request.FromUtc.HasValue)
                query = query.Where(x => x.DueDateUtc >= request.FromUtc.Value);
            if (request.ToUtc.HasValue)
                query = query.Where(x => x.DueDateUtc <= request.ToUtc.Value);
        }
        else if (hasPeriod)
        {
            query = query.Where(x =>
                ((!request.FromUtc.HasValue || x.TransactionDateUtc >= request.FromUtc.Value) &&
                 (!request.ToUtc.HasValue || x.TransactionDateUtc <= request.ToUtc.Value)) ||
                x.Payments.Any(p =>
                    !p.IsReversed &&
                    (!request.FromUtc.HasValue || p.PaidAtUtc >= request.FromUtc.Value) &&
                    (!request.ToUtc.HasValue || p.PaidAtUtc <= request.ToUtc.Value)));
        }

        var transactions = await query
            .Include(x => x.Payments)
            .Include(x => x.Adjustments)
            .ToListAsync(ct);

        var now = DateTime.UtcNow;
        var rows = transactions.Select(x => BuildDebtListItem(x, now)).ToList();

        if (status != "all")
            rows = rows.Where(x => x.Status == status).ToList();

        var filteredIds = rows.Select(x => x.Id).ToHashSet();
        var filteredTransactions = transactions.Where(x => filteredIds.Contains(x.Id)).ToList();
        var totalCount = rows.Count;

        rows = SortDebtRows(rows, request.Sort, sortDirection);

        var summary = new DebtTransactionListSummary(
            filteredTransactions.Sum(x => x.AdjustedPrincipal()),
            filteredTransactions.Sum(x => x.PaidAmount()),
            filteredTransactions.Sum(x => x.Outstanding()),
            rows.Count(x => x.Status is "open" or "partial" or "overdue"),
            rows.Count(x => x.Status == "overdue"),
            rows.Where(x => x.Status == "overdue").Sum(x => x.RemainingAmount),
            hasPeriod
                ? filteredTransactions
                    .Where(x =>
                        (!request.FromUtc.HasValue || x.TransactionDateUtc >= request.FromUtc.Value) &&
                        (!request.ToUtc.HasValue || x.TransactionDateUtc <= request.ToUtc.Value))
                    .Sum(x => x.AdjustedPrincipal())
                : 0m,
            hasPeriod
                ? filteredTransactions
                    .SelectMany(x => x.Payments)
                    .Where(p =>
                        !p.IsReversed &&
                        (!request.FromUtc.HasValue || p.PaidAtUtc >= request.FromUtc.Value) &&
                        (!request.ToUtc.HasValue || p.PaidAtUtc <= request.ToUtc.Value))
                    .Sum(p => p.Amount)
                : 0m);

        var items = rows
            .Skip((request.Page - 1) * request.PageSize)
            .Take(request.PageSize)
            .ToList();

        return Ok(new DebtTransactionListResponse(items, totalCount, request.Page, request.PageSize, summary));
    }

    private async Task<ActionResult<DebtTransactionResponse>> CreateAsync(
        DebtDirection direction,
        CreateDebtTransactionRequest request,
        CancellationToken ct)
    {
        if (request.CounterpartyId is null && string.IsNullOrWhiteSpace(request.CounterpartyName))
            return BadRequest(new { message = "Select an existing profile or provide a name for a new one-time/permanent profile." });
        if (request.CounterpartyId is not null && request.SaveAsPermanent)
            return BadRequest(new { message = "SaveAsPermanent is only used when creating a new profile. Convert an existing one-time profile separately." });
        if (request.DueDateUtc.HasValue && request.TransactionDateUtc.HasValue &&
            request.DueDateUtc.Value.Date < request.TransactionDateUtc.Value.Date)
            return BadRequest(new { message = "The due date cannot be earlier than the transaction date." });

        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);

        Customer? customer = null;
        Supplier? supplier = null;

        if (direction == DebtDirection.Receivable)
        {
            if (request.CounterpartyId.HasValue)
                customer = await db.Customers.SingleOrDefaultAsync(x => x.Id == request.CounterpartyId && x.BusinessId == current.BusinessId, ct);
            else
            {
                customer = new Customer
                {
                    BusinessId = current.BusinessId,
                    Name = request.CounterpartyName!.Trim(),
                    PhoneNumber = request.CounterpartyPhone?.Trim(),
                    ProfileType = request.SaveAsPermanent ? ProfileType.Permanent : ProfileType.OneTime
                };
                db.Customers.Add(customer);
            }

            if (customer is null) return NotFound(new { message = "Customer not found in this business." });

            if (customer.CreditLimit.HasValue)
            {
                var existingRows = await db.DebtTransactions
                    .Where(x => x.BusinessId == current.BusinessId && x.CustomerId == customer.Id && !x.IsReversed)
                    .Include(x => x.Payments)
                    .Include(x => x.Adjustments)
                    .ToListAsync(ct);

                var currentOutstanding = existingRows.Sum(x => x.Outstanding());
                if (currentOutstanding + request.Amount > customer.CreditLimit.Value)
                    return Conflict(new
                    {
                        message = "This transaction would exceed the customer's credit limit.",
                        creditLimit = customer.CreditLimit.Value,
                        currentOutstanding,
                        requestedAmount = request.Amount,
                        availableCredit = Math.Max(0m, customer.CreditLimit.Value - currentOutstanding)
                    });
            }
        }
        else
        {
            if (request.CounterpartyId.HasValue)
                supplier = await db.Suppliers.SingleOrDefaultAsync(x => x.Id == request.CounterpartyId && x.BusinessId == current.BusinessId, ct);
            else
            {
                supplier = new Supplier
                {
                    BusinessId = current.BusinessId,
                    Name = request.CounterpartyName!.Trim(),
                    PhoneNumber = request.CounterpartyPhone?.Trim(),
                    ProfileType = request.SaveAsPermanent ? ProfileType.Permanent : ProfileType.OneTime
                };
                db.Suppliers.Add(supplier);
            }

            if (supplier is null) return NotFound(new { message = "Supplier not found in this business." });
        }

        var debt = new DebtTransaction
        {
            BusinessId = current.BusinessId,
            Direction = direction,
            CustomerId = customer?.Id,
            SupplierId = supplier?.Id,
            CounterpartyNameSnapshot = customer?.Name ?? supplier!.Name,
            Amount = request.Amount,
            Description = request.Description.Trim(),
            TransactionDateUtc = request.TransactionDateUtc?.ToUniversalTime() ?? DateTime.UtcNow,
            DueDateUtc = request.DueDateUtc?.ToUniversalTime()
        };

        db.DebtTransactions.Add(debt);
        db.AuditLogs.Add(CreateAudit("DebtTransaction", debt.Id, "Created", $"Created {direction} for {debt.Amount:N2}."));
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);

        var profileType = customer?.ProfileType ?? supplier!.ProfileType;
        return CreatedAtAction(
            nameof(GetById),
            new { id = debt.Id },
            new DebtTransactionResponse(
                debt.Id, debt.Direction, debt.CustomerId, debt.SupplierId,
                debt.CounterpartyNameSnapshot, profileType, debt.Amount, 0m, debt.Amount,
                debt.Description, debt.TransactionDateUtc, debt.DueDateUtc, false, false));
    }

    private Task<DebtTransaction?> LoadDebt(Guid id, CancellationToken ct) =>
        db.DebtTransactions
            .Where(x => x.BusinessId == current.BusinessId && x.Id == id)
            .Include(x => x.Customer)
            .Include(x => x.Supplier)
            .Include(x => x.Payments)
            .Include(x => x.Adjustments)
            .SingleOrDefaultAsync(ct);

    private static DebtTransactionListItem BuildDebtListItem(DebtTransaction transaction, DateTime now)
    {
        var amount = transaction.AdjustedPrincipal();
        var paid = transaction.PaidAmount();
        var remaining = Math.Max(0m, transaction.Outstanding());

        var isOverdue = remaining > 0m && transaction.DueDateUtc.HasValue && transaction.DueDateUtc.Value < now;
        var status = remaining <= 0m
            ? "paid"
            : isOverdue
                ? "overdue"
                : paid > 0m
                    ? "partial"
                    : "open";

        var lastPayment = transaction.Payments
            .Where(x => !x.IsReversed)
            .Select(x => (DateTime?)x.PaidAtUtc)
            .Max();

        var daysOverdue = isOverdue
            ? Math.Max(1, (int)Math.Floor((now - transaction.DueDateUtc!.Value).TotalDays))
            : (int?)null;

        return new DebtTransactionListItem(
            transaction.Id,
            transaction.CustomerId,
            transaction.SupplierId,
            transaction.CounterpartyNameSnapshot,
            transaction.Description,
            amount,
            paid,
            remaining,
            transaction.TransactionDateUtc,
            transaction.DueDateUtc,
            transaction.CreatedAtUtc,
            status,
            daysOverdue,
            lastPayment);
    }

    private static List<DebtTransactionListItem> SortDebtRows(
        List<DebtTransactionListItem> rows,
        string sort,
        string direction)
    {
        IOrderedEnumerable<DebtTransactionListItem> ordered = sort switch
        {
            "amount" => direction == "desc" ? rows.OrderByDescending(x => x.Amount) : rows.OrderBy(x => x.Amount),
            "createdAt" => direction == "desc" ? rows.OrderByDescending(x => x.CreatedAtUtc) : rows.OrderBy(x => x.CreatedAtUtc),
            "remaining" => direction == "desc" ? rows.OrderByDescending(x => x.RemainingAmount) : rows.OrderBy(x => x.RemainingAmount),
            _ => direction == "desc" ? rows.OrderByDescending(x => x.DueDateUtc) : rows.OrderBy(x => x.DueDateUtc)
        };

        return ordered.ThenBy(x => x.CounterpartyName).ToList();
    }

    internal static DebtTransactionResponse ToResponse(DebtTransaction debt)
    {
        var profileType = debt.Customer?.ProfileType ?? debt.Supplier?.ProfileType ?? ProfileType.OneTime;
        return new DebtTransactionResponse(
            debt.Id, debt.Direction, debt.CustomerId, debt.SupplierId,
            debt.CounterpartyNameSnapshot, profileType, debt.AdjustedPrincipal(), debt.PaidAmount(), debt.Outstanding(),
            debt.Description, debt.TransactionDateUtc, debt.DueDateUtc,
            !debt.IsReversed && debt.DueDateUtc.HasValue && debt.DueDateUtc.Value < DateTime.UtcNow && debt.Outstanding() > 0m,
            debt.IsReversed);
    }

    internal static PaymentResponse ToPaymentResponse(Payment payment) =>
        new(payment.Id, payment.DebtTransactionId, payment.Amount, payment.PaidAtUtc, payment.Reference, payment.Notes);

    private AuditLog CreateAudit(string entityType, Guid entityId, string action, string description) => new()
    {
        BusinessId = current.BusinessId,
        UserId = current.UserId,
        EntityType = entityType,
        EntityId = entityId,
        Action = action,
        Description = description
    };
}