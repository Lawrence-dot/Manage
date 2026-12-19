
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
[Route("api/suppliers")]
public sealed class SuppliersController(
    IAppDbContext db,
    ICurrentBusiness current) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<SupplierListResponse>> GetAll(
        [FromQuery] SupplierListQuery request,
        CancellationToken ct)
    {
        if (request.FromUtc.HasValue &&
            request.ToUtc.HasValue &&
            request.FromUtc.Value > request.ToUtc.Value)
        {
            return BadRequest(new
            {
                message = "FromUtc cannot be later than ToUtc."
            });
        }

        ProfileType? profileType = null;

        if (!string.IsNullOrWhiteSpace(request.ProfileType))
        {
            if (!Enum.TryParse<ProfileType>(
                    request.ProfileType,
                    true,
                    out var parsedProfileType) ||
                !Enum.IsDefined(parsedProfileType))
            {
                return BadRequest(new
                {
                    message = "ProfileType must be permanent or oneTime."
                });
            }

            profileType = parsedProfileType;
        }

        var sort = request.Sort.Trim().ToLowerInvariant();

        if (sort is not ("name" or "outstanding" or "lastactivity"))
        {
            return BadRequest(new
            {
                message = "Sort must be name, outstanding, or lastActivity."
            });
        }

        var page = Math.Max(1, request.Page);
        var pageSize = Math.Clamp(request.PageSize, 1, 100);

        var hasDateFilter =
            request.FromUtc.HasValue || request.ToUtc.HasValue;

        var onlyWithActivity = request.OnlyWithActivityInPeriod
            ?? hasDateFilter;

        var query = db.Suppliers
            .Where(x => x.BusinessId == current.BusinessId);

        if (!string.IsNullOrWhiteSpace(request.Search))
        {
            var term = request.Search.Trim();

            query = query.Where(x =>
                x.Name.Contains(term) ||
                (x.PhoneNumber != null &&
                 x.PhoneNumber.Contains(term)));
        }

        if (profileType.HasValue)
        {
            query = query.Where(x => x.ProfileType == profileType.Value);
        }

        var suppliers = await query
            .Include(x => x.DebtTransactions)
                .ThenInclude(x => x.Payments)
            .Include(x => x.DebtTransactions)
                .ThenInclude(x => x.Adjustments)
            .AsNoTracking()
            .ToListAsync(ct);

        var items = suppliers.Select(supplier =>
        {
            var debts = supplier.DebtTransactions
                .Where(x =>
                    !x.IsReversed &&
                    x.Direction == DebtDirection.Payable)
                .ToList();

            var currentOutstanding = debts.Sum(x => x.Outstanding());

            var createdInPeriod = debts
                .Where(x => IsInPeriod(
                    x.TransactionDateUtc,
                    request.FromUtc,
                    request.ToUtc))
                .ToList();

            var paymentsInPeriod = debts
                .SelectMany(x => x.Payments)
                .Where(x =>
                    !x.IsReversed &&
                    IsInPeriod(
                        x.PaidAtUtc,
                        request.FromUtc,
                        request.ToUtc))
                .ToList();

            var creditReceivedInPeriod = createdInPeriod
                .Sum(x => x.AdjustedPrincipal());

            var paidInPeriod = paymentsInPeriod.Sum(x => x.Amount);

            var activeDebtIds = createdInPeriod
                .Select(x => x.Id)
                .Concat(paymentsInPeriod.Select(x => x.DebtTransactionId))
                .Distinct()
                .ToHashSet();

            var activityCount = activeDebtIds.Count;

            DateTime? lastActivityAtUtc = debts
                .SelectMany(x =>
                    x.Payments
                        .Where(p => !p.IsReversed)
                        .Select(p => (DateTime?)p.PaidAtUtc)
                        .Append(x.TransactionDateUtc))
                .Max();

        return new SupplierListItem(
            supplier.Id,
            supplier.Name,
            supplier.PhoneNumber,
            supplier.ProfileType,
            supplier.CreatedAtUtc,
            currentOutstanding,
            creditReceivedInPeriod,
            paidInPeriod,
            activityCount,
            lastActivityAtUtc);
        
        }).ToList();

        if (onlyWithActivity && hasDateFilter)
        {
            items = items
                .Where(x => x.ActivityCountInPeriod > 0)
                .ToList();
        }

        items = sort switch
        {
            "outstanding" => items
                .OrderByDescending(x => x.CurrentOutstanding)
                .ThenBy(x => x.Name)
                .ToList(),

            "lastactivity" => items
                .OrderByDescending(x => x.LastActivityAtUtc)
                .ThenBy(x => x.Name)
                .ToList(),

            _ => items
                .OrderBy(x => x.Name)
                .ToList()
        };

        var totalCount = items.Count;

        var summary = new SupplierListSummary(
            items.Sum(x => x.CurrentOutstanding),
            items.Sum(x => x.CreditReceivedInPeriod),
            items.Sum(x => x.PaidInPeriod),
            items.Count(x => x.ActivityCountInPeriod > 0));

        var pagedItems = items
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToList();

        return Ok(new SupplierListResponse(
            pagedItems,
            totalCount,
            page,
            pageSize,
            summary));
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<SupplierDetailResponse>> GetById(
        Guid id,
        CancellationToken ct)
    {
        var supplier = await db.Suppliers
            .Where(x =>
                x.BusinessId == current.BusinessId &&
                x.Id == id)
            .Include(x => x.DebtTransactions)
                .ThenInclude(x => x.Payments)
            .Include(x => x.DebtTransactions)
                .ThenInclude(x => x.Adjustments)
            .AsNoTracking()
            .SingleOrDefaultAsync(ct);

        if (supplier is null)
            return NotFound();

        var debts = supplier.DebtTransactions
            .Where(x =>
                !x.IsReversed &&
                x.Direction == DebtDirection.Payable)
            .ToList();

        return Ok(new SupplierDetailResponse(
            supplier.Id,
            supplier.Name,
            supplier.PhoneNumber,
            supplier.Notes,
            supplier.ProfileType,
            debts.Sum(x => x.Outstanding()),
            debts.Sum(x => x.AdjustedPrincipal()),
            debts.Sum(x => x.PaidAmount()),
            supplier.CreatedAtUtc));
    }

    [HttpGet("{id:guid}/transactions")]
    public async Task<ActionResult<CounterpartyTransactionHistoryResponse>>
        GetTransactions(
            Guid id,
            [FromQuery] TransactionHistoryQuery request,
            CancellationToken ct)
    {
        if (request.FromUtc.HasValue &&
            request.ToUtc.HasValue &&
            request.FromUtc.Value > request.ToUtc.Value)
        {
            return BadRequest(new
            {
                message = "FromUtc cannot be later than ToUtc."
            });
        }

        var supplier = await db.Suppliers
            .AsNoTracking()
            .Where(x =>
                x.BusinessId == current.BusinessId &&
                x.Id == id)
            .Select(x => new
            {
                x.Id,
                x.Name,
                x.ProfileType
            })
            .SingleOrDefaultAsync(ct);

        if (supplier is null)
            return NotFound();

        var query = db.DebtTransactions
            .AsNoTracking()
            .Where(x =>
                x.BusinessId == current.BusinessId &&
                x.Direction == DebtDirection.Payable &&
                x.SupplierId == id);

        if (request.FromUtc.HasValue)
        {
            query = query.Where(x =>
                x.TransactionDateUtc >= request.FromUtc.Value);
        }

        if (request.ToUtc.HasValue)
        {
            query = query.Where(x =>
                x.TransactionDateUtc <= request.ToUtc.Value);
        }

        var allTransactions = await query
            .Include(x => x.Payments)
            .Include(x => x.Adjustments)
            .OrderByDescending(x => x.TransactionDateUtc)
            .ThenByDescending(x => x.CreatedAtUtc)
            .ToListAsync(ct);

        var totalCount = allTransactions.Count;

        var financialTransactions = allTransactions
            .Where(x => !x.IsReversed)
            .ToList();

        var totalCredit = financialTransactions
            .Sum(x => x.AdjustedPrincipal());

        var totalPaid = financialTransactions
            .Sum(x => x.PaidAmount());

        var transactions = allTransactions
            .Skip((request.Page - 1) * request.PageSize)
            .Take(request.PageSize)
            .ToList();

        var items = transactions
            .Select(ToHistoryItem)
            .ToList();

        var totalPages = (int)Math.Ceiling(
            totalCount / (double)request.PageSize);

        return Ok(new CounterpartyTransactionHistoryResponse(
            supplier.Id,
            supplier.Name,
            supplier.ProfileType,
            request.FromUtc,
            request.ToUtc,
            totalCredit,
            totalPaid,
            Math.Max(0m, totalCredit - totalPaid),
            totalCount,
            request.Page,
            request.PageSize,
            totalPages,
            items));
    }

    [HttpPost]
    public async Task<ActionResult<SupplierResponse>> Create(
        CreateSupplierRequest request,
        CancellationToken ct)
    {
        if (!Enum.IsDefined(request.ProfileType))
        {
            return BadRequest(new
            {
                message = "Unsupported supplier profile type."
            });
        }

        var supplier = new Supplier
        {
            BusinessId = current.BusinessId,
            Name = request.Name.Trim(),
            PhoneNumber = request.PhoneNumber?.Trim(),
            Notes = request.Notes?.Trim(),
            ProfileType = request.ProfileType
        };

        db.Suppliers.Add(supplier);
        await db.SaveChangesAsync(ct);

        return CreatedAtAction(
            nameof(GetById),
            new { id = supplier.Id },
            ToResponse(supplier));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<SupplierResponse>> Update(
        Guid id,
        UpdateSupplierRequest request,
        CancellationToken ct)
    {
        var supplier = await db.Suppliers
            .Where(x =>
                x.BusinessId == current.BusinessId &&
                x.Id == id)
            .Include(x => x.DebtTransactions)
                .ThenInclude(x => x.Payments)
            .Include(x => x.DebtTransactions)
                .ThenInclude(x => x.Adjustments)
            .SingleOrDefaultAsync(ct);

        if (supplier is null)
            return NotFound();

        supplier.Name = request.Name.Trim();
        supplier.PhoneNumber = request.PhoneNumber?.Trim();
        supplier.Notes = request.Notes?.Trim();
        supplier.UpdatedAtUtc = DateTime.UtcNow;

        await db.SaveChangesAsync(ct);

        return Ok(ToResponse(supplier));
    }

    [HttpPost("{id:guid}/convert")]
    public async Task<ActionResult<SupplierResponse>> ConvertToPermanent(
        Guid id,
        CancellationToken ct)
    {
        var supplier = await db.Suppliers
            .Where(x =>
                x.BusinessId == current.BusinessId &&
                x.Id == id)
            .Include(x => x.DebtTransactions)
                .ThenInclude(x => x.Payments)
            .Include(x => x.DebtTransactions)
                .ThenInclude(x => x.Adjustments)
            .SingleOrDefaultAsync(ct);

        if (supplier is null)
            return NotFound();

        supplier.ProfileType = ProfileType.Permanent;
        supplier.UpdatedAtUtc = DateTime.UtcNow;

        await db.SaveChangesAsync(ct);

        return Ok(ToResponse(supplier));
    }

    private static bool IsInPeriod(
        DateTime value,
        DateTime? fromUtc,
        DateTime? toUtc)
    {
        return (!fromUtc.HasValue || value >= fromUtc.Value) &&
               (!toUtc.HasValue || value <= toUtc.Value);
    }

    private static TransactionHistoryItem ToHistoryItem(
        DebtTransaction transaction)
    {
        var totalPaid = transaction.PaidAmount();

        return new TransactionHistoryItem(
            transaction.Id,
            transaction.Description,
            transaction.CounterpartyNameSnapshot,
            transaction.AdjustedPrincipal(),
            totalPaid,
            transaction.Outstanding(),
            transaction.TransactionDateUtc,
            transaction.DueDateUtc,
            !transaction.IsReversed &&
            transaction.DueDateUtc.HasValue &&
            transaction.DueDateUtc.Value < DateTime.UtcNow &&
            transaction.Outstanding() > 0m,
            transaction.Payments
                .OrderByDescending(x => x.PaidAtUtc)
                .Select(x => new TransactionHistoryPayment(
                    x.Id,
                    x.Amount,
                    x.PaidAtUtc,
                    x.Reference,
                    x.Notes,
                    x.IsReversed,
                    x.ReversalReason))
                .ToList(),
            transaction.IsReversed);
    }

    private static SupplierResponse ToResponse(Supplier supplier)
    {
        var activeDebts = supplier.DebtTransactions
            .Where(x =>
                !x.IsReversed &&
                x.Direction == DebtDirection.Payable)
            .ToList();

        return new SupplierResponse(
            supplier.Id,
            supplier.Name,
            supplier.PhoneNumber,
            supplier.Notes,
            supplier.ProfileType,
            activeDebts.Sum(x => x.AdjustedPrincipal()),
            activeDebts.Sum(x => x.PaidAmount()),
            activeDebts.Sum(x => x.Outstanding()),
            supplier.CreatedAtUtc);
    }
}
