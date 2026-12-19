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
[Route("api/customers")]
public sealed class CustomersController(IAppDbContext db, ICurrentBusiness current) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<CustomerResponse>>> GetAll([FromQuery] string? search, CancellationToken ct)
    {
        var query = db.Customers.Where(x => x.BusinessId == current.BusinessId);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(x => x.Name.Contains(term) || (x.PhoneNumber != null && x.PhoneNumber.Contains(term)));
        }
        var customers = await query.Include(x => x.DebtTransactions).ThenInclude(x => x.Payments)
            .Include(x => x.DebtTransactions).ThenInclude(x => x.Adjustments)
            .OrderBy(x => x.Name).ToListAsync(ct);
        return Ok(customers.Select(ToResponse).ToList());
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<CustomerResponse>> GetById(Guid id, CancellationToken ct)
    {
        var customer = await db.Customers.Where(x => x.BusinessId == current.BusinessId && x.Id == id)
            .Include(x => x.DebtTransactions).ThenInclude(x => x.Payments)
            .Include(x => x.DebtTransactions).ThenInclude(x => x.Adjustments).SingleOrDefaultAsync(ct);
        return customer is null ? NotFound() : Ok(ToResponse(customer));
    }

    [HttpGet("{id:guid}/transactions")]
    public async Task<ActionResult<CounterpartyTransactionHistoryResponse>> GetTransactions(
        Guid id,
        [FromQuery] TransactionHistoryQuery request,
        CancellationToken ct)
    {
        if (request.FromUtc.HasValue && request.ToUtc.HasValue && request.FromUtc.Value > request.ToUtc.Value)
            return BadRequest(new { message = "FromUtc cannot be later than ToUtc." });

        var customer = await db.Customers.AsNoTracking()
            .Where(x => x.BusinessId == current.BusinessId && x.Id == id)
            .Select(x => new { x.Id, x.Name, x.ProfileType })
            .SingleOrDefaultAsync(ct);

        if (customer is null) return NotFound();

        var query = db.DebtTransactions.AsNoTracking()
            .Where(x => x.BusinessId == current.BusinessId
                && x.Direction == DebtDirection.Receivable
                && x.CustomerId == id);
        if (request.FromUtc.HasValue) query = query.Where(x => x.TransactionDateUtc >= request.FromUtc.Value);
        if (request.ToUtc.HasValue) query = query.Where(x => x.TransactionDateUtc <= request.ToUtc.Value);
        var allTransactions = await query.Include(x => x.Payments).Include(x => x.Adjustments)
            .OrderByDescending(x => x.TransactionDateUtc).ThenByDescending(x => x.CreatedAtUtc).ToListAsync(ct);
        var totalCount = allTransactions.Count;
        var financialTransactions = allTransactions.Where(x => !x.IsReversed).ToList();
        var totalCredit = financialTransactions.Sum(x => x.AdjustedPrincipal());
        var totalPaid = financialTransactions.Sum(x => x.PaidAmount());
        var transactions = allTransactions.Skip((request.Page - 1) * request.PageSize).Take(request.PageSize).ToList();
        var items = transactions.Select(ToHistoryItem).ToList();
        var totalPages = (int)Math.Ceiling(totalCount / (double)request.PageSize);

        return Ok(new CounterpartyTransactionHistoryResponse(
            customer.Id,
            customer.Name,
            customer.ProfileType,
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
    public async Task<ActionResult<CustomerResponse>> Create(CreateCustomerRequest request, CancellationToken ct)
    {
        if (!Enum.IsDefined(request.ProfileType))
            return BadRequest(new { message = "Unsupported customer profile type." });
        if (request.ProfileType == ProfileType.OneTime && request.CreditLimit.HasValue)
            return BadRequest(new { message = "One-time customers cannot have a credit limit. Convert the profile to permanent first." });
        if (!PhoneNumberNormalizer.TryNormalize(request.PhoneNumber, out var normalizedPhone))
            return BadRequest(new { message = "Enter a valid phone number. Nigerian numbers such as 08012345678 are accepted and stored in international format." });
        if (await db.Customers.AnyAsync(x => x.BusinessId == current.BusinessId && x.PhoneNumber == normalizedPhone, ct))
            return Conflict(new { message = "A customer with this phone number already exists in your business." });

        var customer = new Customer
        {
            BusinessId = current.BusinessId,
            Name = request.Name.Trim(),
            PhoneNumber = normalizedPhone,
            Notes = request.Notes?.Trim(),
            ProfileType = request.ProfileType,
            CreditLimit = request.CreditLimit
        };
        db.Customers.Add(customer);
        if (customer.CreditLimit.HasValue)
        {
            db.CreditLimitHistories.Add(new CreditLimitHistory
            {
                BusinessId = current.BusinessId, CustomerId = customer.Id, PreviousLimit = null,
                NewLimit = customer.CreditLimit, Reason = "Initial credit limit at profile creation.", ChangedByUserId = current.UserId
            });
        }
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (IsPhoneNumberUniqueViolation(ex))
        {
            return Conflict(new { message = "A customer with this phone number already exists in your business." });
        }

        return CreatedAtAction(nameof(GetById), new { id = customer.Id }, ToResponse(customer));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<CustomerResponse>> Update(Guid id, UpdateCustomerRequest request, CancellationToken ct)
    {
        var customer = await db.Customers.Where(x => x.BusinessId == current.BusinessId && x.Id == id)
            .Include(x => x.DebtTransactions).ThenInclude(x => x.Payments)
            .Include(x => x.DebtTransactions).ThenInclude(x => x.Adjustments).SingleOrDefaultAsync(ct);
        if (customer is null) return NotFound();
        if (!PhoneNumberNormalizer.TryNormalize(request.PhoneNumber, out var normalizedPhone))
            return BadRequest(new { message = "Enter a valid phone number. Nigerian numbers such as 08012345678 are accepted and stored in international format." });
        if (await db.Customers.AnyAsync(x => x.BusinessId == current.BusinessId && x.Id != id && x.PhoneNumber == normalizedPhone, ct))
            return Conflict(new { message = "A customer with this phone number already exists in your business." });

        customer.Name = request.Name.Trim();
        customer.PhoneNumber = normalizedPhone;
        customer.Notes = request.Notes?.Trim();
        customer.UpdatedAtUtc = DateTime.UtcNow;
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (IsPhoneNumberUniqueViolation(ex))
        {
            return Conflict(new { message = "A customer with this phone number already exists in your business." });
        }

        return Ok(ToResponse(customer));
    }

    [HttpPost("{id:guid}/convert")]
    public async Task<ActionResult<CustomerResponse>> ConvertToPermanent(Guid id, CancellationToken ct)
    {
        var customer = await db.Customers.Where(x => x.BusinessId == current.BusinessId && x.Id == id)
            .Include(x => x.DebtTransactions).ThenInclude(x => x.Payments)
            .Include(x => x.DebtTransactions).ThenInclude(x => x.Adjustments).SingleOrDefaultAsync(ct);
        if (customer is null) return NotFound();
        customer.ProfileType = ProfileType.Permanent;
        customer.UpdatedAtUtc = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        return Ok(ToResponse(customer));
    }

    private static bool IsPhoneNumberUniqueViolation(DbUpdateException exception)
    {
        return exception.InnerException?.Message.Contains(
            "IX_Customers_BusinessId_PhoneNumber",
            StringComparison.OrdinalIgnoreCase) == true;
    }

    private static TransactionHistoryItem ToHistoryItem(DebtTransaction transaction)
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
            !transaction.IsReversed && transaction.DueDateUtc.HasValue
                && transaction.DueDateUtc.Value < DateTime.UtcNow
                && transaction.Outstanding() > 0m,
            transaction.Payments
                .OrderByDescending(x => x.PaidAtUtc)
                .Select(x => new TransactionHistoryPayment(
                    x.Id, x.Amount, x.PaidAtUtc, x.Reference, x.Notes, x.IsReversed, x.ReversalReason))
                .ToList(), transaction.IsReversed);
    }

    private static CustomerResponse ToResponse(Customer customer)
    {
        var activeDebts = customer.DebtTransactions.Where(x => !x.IsReversed && x.Direction == DebtDirection.Receivable).ToList();
        var totalCredit = activeDebts.Sum(x => x.AdjustedPrincipal());
        var totalPaid = activeDebts.Sum(x => x.PaidAmount());
        return new CustomerResponse(customer.Id, customer.Name, customer.PhoneNumber, customer.Notes,
            customer.ProfileType, customer.CreditLimit, totalCredit, totalPaid,
            Math.Max(0m, totalCredit - totalPaid), customer.CreatedAtUtc);
    }
}
