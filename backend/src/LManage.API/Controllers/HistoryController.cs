
using LManage.API.Services;
using LManage.Application.Abstractions;
using LManage.Application.Contracts;
using LManage.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LManage.API.Controllers;

[ApiController]
[Authorize]
[Route("api/history")]
public sealed class HistoryController(
    IAppDbContext db,
    ICurrentBusiness current) : ControllerBase
{
    private static readonly HashSet<string> AllowedKinds =
    [
        "receivable-created",
        "receivable-payment",
        "payable-created",
        "payable-payment"
    ];

    [HttpGet]
    public async Task<ActionResult<HistoryResponse>> GetHistory(
        [FromQuery] HistoryQuery query,
        CancellationToken ct)
    {
        if (!ValidateQuery(query, out var error))
            return BadRequest(new { message = error });

        var events = await GetFilteredEvents(query, ct);

        var summary = BuildSummary(events);

        var ordered = ApplySorting(events, query.Sort);

        var items = ordered
            .Skip((query.Page - 1) * query.PageSize)
            .Take(query.PageSize)
            .ToList();

        return Ok(new HistoryResponse(
            items,
            events.Count,
            query.Page,
            query.PageSize,
            summary));
    }

    [HttpGet("export/pdf")]
    public async Task<IActionResult> ExportPdf(
        [FromQuery] HistoryQuery query,
        CancellationToken ct)
    {
        if (!ValidateQuery(query, out var error))
            return BadRequest(new { message = error });

        var events = ApplySorting(
            await GetFilteredEvents(query, ct),
            query.Sort)
            .ToList();

        var business = await db.Businesses
            .AsNoTracking()
            .FirstOrDefaultAsync(
                x => x.Id == current.BusinessId,
                ct);

        if (business is null)
            return NotFound(new { message = "Business not found." });

        var summary = BuildSummary(events);

        var summaryText =
            $"Events: {summary.Count:N0} | " +
            $"Total event amount: {summary.TotalAmount:N2} {business.CurrencyCode} | " +
            string.Join(
                " | ",
                summary.ByKind.Select(x => $"{x.Key}: {x.Value:N2}"));

        var pdf = LManagePdfService.Generate<HistoryEventItem>(
            "Financial History",
            business,
            query.FromUtc,
            query.ToUtc,
            summaryText,
            events);

        return File(
            pdf,
            "application/pdf",
            $"lmanage-history-{DateTime.UtcNow:yyyyMMddHHmmss}.pdf");
    }

    private async Task<List<HistoryEventItem>> GetFilteredEvents(
        HistoryQuery query,
        CancellationToken ct)
    {
        var kinds = string.IsNullOrWhiteSpace(query.Kind)
            ? AllowedKinds
            : query.Kind
                .Split(
                    ',',
                    StringSplitOptions.RemoveEmptyEntries |
                    StringSplitOptions.TrimEntries)
                .Select(x => x.ToLowerInvariant())
                .ToHashSet();

        var events = new List<HistoryEventItem>();

        var transactionsQuery = db.DebtTransactions
            .AsNoTracking()
            .Where(x =>
                x.BusinessId == current.BusinessId
                && !x.IsReversed);

        if (query.FromUtc.HasValue)
        {
            transactionsQuery = transactionsQuery.Where(x =>
                x.TransactionDateUtc >= query.FromUtc.Value);
        }

        if (query.ToUtc.HasValue)
        {
            transactionsQuery = transactionsQuery.Where(x =>
                x.TransactionDateUtc <= query.ToUtc.Value);
        }

        if (kinds.Contains("receivable-created"))
        {
            var receivables = await transactionsQuery
                .Where(x => x.Direction == DebtDirection.Receivable)
                .Select(x => new HistoryEventItem(
                    x.Id,
                    "receivable-created",
                    x.TransactionDateUtc,
                    x.CustomerId,
                    x.CounterpartyNameSnapshot,
                    x.Amount,
                    x.Description,
                    x.Id,
                    "receivable"))
                .ToListAsync(ct);

            events.AddRange(receivables);
        }

        if (kinds.Contains("payable-created"))
        {
            var payables = await transactionsQuery
                .Where(x => x.Direction == DebtDirection.Payable)
                .Select(x => new HistoryEventItem(
                    x.Id,
                    "payable-created",
                    x.TransactionDateUtc,
                    x.SupplierId,
                    x.CounterpartyNameSnapshot,
                    x.Amount,
                    x.Description,
                    x.Id,
                    "payable"))
                .ToListAsync(ct);

            events.AddRange(payables);
        }

        var paymentsQuery = db.Payments
            .AsNoTracking()
            .Where(x =>
                x.BusinessId == current.BusinessId
                && !x.IsReversed
                && x.DebtTransaction != null
                && !x.DebtTransaction.IsReversed);

        if (query.FromUtc.HasValue)
        {
            paymentsQuery = paymentsQuery.Where(x =>
                x.PaidAtUtc >= query.FromUtc.Value);
        }

        if (query.ToUtc.HasValue)
        {
            paymentsQuery = paymentsQuery.Where(x =>
                x.PaidAtUtc <= query.ToUtc.Value);
        }

        if (kinds.Contains("receivable-payment"))
        {
            var receivablePayments = await paymentsQuery
                .Where(x =>
                    x.DebtTransaction!.Direction == DebtDirection.Receivable)
                .Select(x => new HistoryEventItem(
                    x.Id,
                    "receivable-payment",
                    x.PaidAtUtc,
                    x.DebtTransaction!.CustomerId,
                    x.DebtTransaction.CounterpartyNameSnapshot,
                    x.Amount,
                    string.IsNullOrWhiteSpace(x.Notes)
                        ? $"Payment on {x.DebtTransaction.Description}"
                        : x.Notes!,
                    x.DebtTransactionId,
                    "receivable"))
                .ToListAsync(ct);

            events.AddRange(receivablePayments);
        }

        if (kinds.Contains("payable-payment"))
        {
            var payablePayments = await paymentsQuery
                .Where(x =>
                    x.DebtTransaction!.Direction == DebtDirection.Payable)
                .Select(x => new HistoryEventItem(
                    x.Id,
                    "payable-payment",
                    x.PaidAtUtc,
                    x.DebtTransaction!.SupplierId,
                    x.DebtTransaction.CounterpartyNameSnapshot,
                    x.Amount,
                    string.IsNullOrWhiteSpace(x.Notes)
                        ? $"Payment on {x.DebtTransaction.Description}"
                        : x.Notes!,
                    x.DebtTransactionId,
                    "payable"))
                .ToListAsync(ct);

            events.AddRange(payablePayments);
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var search = query.Search.Trim();

            events = events
                .Where(x =>
                    x.CounterpartyName.Contains(
                        search,
                        StringComparison.OrdinalIgnoreCase)
                    || x.Description.Contains(
                        search,
                        StringComparison.OrdinalIgnoreCase))
                .ToList();
        }

        return events;
    }

    private static HistorySummary BuildSummary(
        IReadOnlyList<HistoryEventItem> events)
    {
        var byKind = AllowedKinds.ToDictionary(
            kind => kind,
            kind => events
                .Where(x => x.Kind == kind)
                .Sum(x => x.Amount));

        return new HistorySummary(
            events.Sum(x => x.Amount),
            events.Count,
            byKind);
    }

    private static IOrderedEnumerable<HistoryEventItem> ApplySorting(
        IEnumerable<HistoryEventItem> events,
        string sort)
    {
        return sort.Equals(
            "date_asc",
            StringComparison.OrdinalIgnoreCase)
                ? events
                    .OrderBy(x => x.OccurredAtUtc)
                    .ThenBy(x => x.Id)
                : events
                    .OrderByDescending(x => x.OccurredAtUtc)
                    .ThenBy(x => x.Id);
    }

    private static bool ValidateQuery(
        HistoryQuery query,
        out string error)
    {
        error = string.Empty;

        if (query.Page < 1)
        {
            error = "Page must be greater than zero.";
            return false;
        }

        if (query.PageSize is < 1 or > 100)
        {
            error = "PageSize must be between 1 and 100.";
            return false;
        }

        if (query.FromUtc.HasValue
            && query.ToUtc.HasValue
            && query.FromUtc.Value > query.ToUtc.Value)
        {
            error = "FromUtc cannot be later than ToUtc.";
            return false;
        }

        if (!query.Sort.Equals(
                "date_desc",
                StringComparison.OrdinalIgnoreCase)
            && !query.Sort.Equals(
                "date_asc",
                StringComparison.OrdinalIgnoreCase))
        {
            error = "Sort must be date_desc or date_asc.";
            return false;
        }

        if (!string.IsNullOrWhiteSpace(query.Kind))
        {
            var kinds = query.Kind.Split(
                ',',
                StringSplitOptions.RemoveEmptyEntries |
                StringSplitOptions.TrimEntries);

            if (kinds.Length == 0
                || kinds.Any(x =>
                    !AllowedKinds.Contains(x.ToLowerInvariant())))
            {
                error =
                    "Kind contains an unsupported value. Supported kinds: "
                    + string.Join(", ", AllowedKinds);

                return false;
            }
        }

        return true;
    }
}
