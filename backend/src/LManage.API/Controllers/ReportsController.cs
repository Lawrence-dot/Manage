using System.Globalization;
using System.Text;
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
[Route("api/reports")]
public sealed class ReportsController(IAppDbContext db, ICurrentBusiness current) : ControllerBase
{
    [HttpGet("receivables")]
    public async Task<ActionResult<IReadOnlyList<DebtReportRow>>> Receivables([FromQuery] ReportDateQuery dates, CancellationToken ct)
    {
        if (!ValidateDates(dates)) return BadRequest(new { message = "FromUtc cannot be later than ToUtc." });
        return Ok(await GetDebtRows(DebtDirection.Receivable, dates, ct));
    }

    [HttpGet("payables")]
    public async Task<ActionResult<IReadOnlyList<DebtReportRow>>> Payables([FromQuery] ReportDateQuery dates, CancellationToken ct)
    {
        if (!ValidateDates(dates)) return BadRequest(new { message = "FromUtc cannot be later than ToUtc." });
        return Ok(await GetDebtRows(DebtDirection.Payable, dates, ct));
    }

    [HttpGet("collections")]
    public async Task<ActionResult<IReadOnlyList<PaymentReportRow>>> Collections([FromQuery] ReportDateQuery dates, CancellationToken ct)
    {
        if (!ValidateDates(dates)) return BadRequest(new { message = "FromUtc cannot be later than ToUtc." });
        return Ok(await GetPaymentRows(DebtDirection.Receivable, dates, ct));
    }

    [HttpGet("supplier-payments")]
    public async Task<ActionResult<IReadOnlyList<PaymentReportRow>>> SupplierPayments([FromQuery] ReportDateQuery dates, CancellationToken ct)
    {
        if (!ValidateDates(dates)) return BadRequest(new { message = "FromUtc cannot be later than ToUtc." });
        return Ok(await GetPaymentRows(DebtDirection.Payable, dates, ct));
    }

    [HttpGet("overdue")]
    public async Task<ActionResult<IReadOnlyList<DebtReportRow>>> Overdue([FromQuery] ReportDateQuery dates, CancellationToken ct)
    {
        if (!ValidateDates(dates)) return BadRequest(new { message = "FromUtc cannot be later than ToUtc." });
        var rows = await GetDebtRows(null, dates, ct);
        return Ok(rows.Where(x => x.OutstandingBalance > 0m && x.DueDateUtc.HasValue && x.DueDateUtc.Value < DateTime.UtcNow).ToList());
    }

    [HttpGet("customer-performance")]
    public async Task<ActionResult<IReadOnlyList<CustomerPerformanceReportRow>>> CustomerPerformance(CancellationToken ct)
        => Ok(await GetCustomerPerformanceRows(ct));

    [HttpGet("cash-flow")]
    public async Task<ActionResult<IReadOnlyList<CashFlowReportRow>>> CashFlow([FromQuery] ReportDateQuery dates, CancellationToken ct)
    {
        if (!ValidateDates(dates)) return BadRequest(new { message = "FromUtc cannot be later than ToUtc." });
        return Ok(await GetCashFlowRows(dates, ct));
    }

    [HttpGet("{reportType}/export")]
    public async Task<IActionResult> Export(string reportType, [FromQuery] ReportDateQuery dates, CancellationToken ct)
    {
        if (!ValidateDates(dates)) return BadRequest(new { message = "FromUtc cannot be later than ToUtc." });
        string csv;
        switch (reportType.ToLowerInvariant())
        {
            case "receivables": csv = ToCsv(await GetDebtRows(DebtDirection.Receivable, dates, ct)); break;
            case "payables": csv = ToCsv(await GetDebtRows(DebtDirection.Payable, dates, ct)); break;
            case "overdue": csv = ToCsv((await GetDebtRows(null, dates, ct)).Where(x => x.OutstandingBalance > 0m && x.DueDateUtc < DateTime.UtcNow).ToList()); break;
            case "collections": csv = ToCsv(await GetPaymentRows(DebtDirection.Receivable, dates, ct)); break;
            case "supplier-payments": csv = ToCsv(await GetPaymentRows(DebtDirection.Payable, dates, ct)); break;
            case "customer-performance": csv = ToCsv(await GetCustomerPerformanceRows(ct)); break;
            case "cash-flow": csv = ToCsv(await GetCashFlowRows(dates, ct)); break;
            default: return BadRequest(new { message = "Unsupported report type. Supported: receivables, payables, overdue, collections, supplier-payments, customer-performance, cash-flow." });
        }
        var bytes = new UTF8Encoding(true).GetBytes(csv);
        return File(bytes, "text/csv; charset=utf-8", $"lmanage-{reportType}-{DateTime.UtcNow:yyyyMMddHHmmss}.csv");
    }

    private async Task<List<CustomerPerformanceReportRow>> GetCustomerPerformanceRows(CancellationToken ct)
    {
        var customers = await db.Customers.Where(x => x.BusinessId == current.BusinessId)
            .Include(x => x.DebtTransactions).ThenInclude(x => x.Payments)
            .Include(x => x.DebtTransactions).ThenInclude(x => x.Adjustments).ToListAsync(ct);
        var ids = customers.Select(x => x.Id).ToList();
        var latestScores = await db.CreditScoreHistories.Where(x => x.BusinessId == current.BusinessId && ids.Contains(x.CustomerId))
            .GroupBy(x => x.CustomerId).Select(g => g.OrderByDescending(x => x.CreatedAtUtc).First())
            .ToDictionaryAsync(x => x.CustomerId, ct);
        return customers.Select(customer =>
        {
            var debts = customer.DebtTransactions.Where(x => x.Direction == DebtDirection.Receivable && !x.IsReversed).ToList();
            var totalCredit = debts.Sum(x => x.AdjustedPrincipal());
            var totalPaid = debts.Sum(x => x.PaidAmount());
            latestScores.TryGetValue(customer.Id, out var score);
            return new CustomerPerformanceReportRow(customer.Id, customer.Name, debts.Count,
                totalCredit, totalPaid, Math.Max(0m, totalCredit - totalPaid), score?.Score, score?.Grade ?? "NotCalculated");
        }).OrderByDescending(x => x.OutstandingBalance).ToList();
    }

    private async Task<List<CashFlowReportRow>> GetCashFlowRows(ReportDateQuery dates, CancellationToken ct)
    {
        if (!ValidateDates(dates)) return [];
        var from = dates.FromUtc ?? DateTime.UtcNow.AddMonths(-11);
        var to = dates.ToUtc ?? DateTime.UtcNow;
        var debts = await db.DebtTransactions.Where(x => x.BusinessId == current.BusinessId && !x.IsReversed
                && x.TransactionDateUtc >= from && x.TransactionDateUtc <= to).ToListAsync(ct);
        var payments = await db.Payments.Where(x => x.BusinessId == current.BusinessId && !x.IsReversed
                && x.PaidAtUtc >= from && x.PaidAtUtc <= to)
            .Include(x => x.DebtTransaction).ToListAsync(ct);
        var start = new DateTime(from.Year, from.Month, 1, 0, 0, 0, DateTimeKind.Utc);
        var end = new DateTime(to.Year, to.Month, 1, 0, 0, 0, DateTimeKind.Utc);
        var rows = new List<CashFlowReportRow>();
        for (var month = start; month <= end; month = month.AddMonths(1))
        {
            var monthDebts = debts.Where(x => x.TransactionDateUtc.Year == month.Year && x.TransactionDateUtc.Month == month.Month).ToList();
            var monthPayments = payments.Where(x => x.PaidAtUtc.Year == month.Year && x.PaidAtUtc.Month == month.Month).ToList();
            rows.Add(new CashFlowReportRow(month.Year, month.Month,
                monthPayments.Where(x => x.DebtTransaction.Direction == DebtDirection.Receivable).Sum(x => x.Amount),
                monthPayments.Where(x => x.DebtTransaction.Direction == DebtDirection.Payable).Sum(x => x.Amount),
                monthDebts.Where(x => x.Direction == DebtDirection.Receivable).Sum(x => x.Amount),
                monthDebts.Where(x => x.Direction == DebtDirection.Payable).Sum(x => x.Amount)));
        }
        return rows;
    }

    private async Task<List<DebtReportRow>> GetDebtRows(DebtDirection? direction, ReportDateQuery dates, CancellationToken ct)
    {
        if (!ValidateDates(dates)) return [];
        var query = db.DebtTransactions.Where(x => x.BusinessId == current.BusinessId && !x.IsReversed);
        if (direction.HasValue) query = query.Where(x => x.Direction == direction.Value);
        if (dates.FromUtc.HasValue) query = query.Where(x => x.TransactionDateUtc >= dates.FromUtc.Value);
        if (dates.ToUtc.HasValue) query = query.Where(x => x.TransactionDateUtc <= dates.ToUtc.Value);
        var debts = await query.Include(x => x.Payments).Include(x => x.Adjustments).ToListAsync(ct);
        return debts.Select(x => new DebtReportRow(x.Id, x.CounterpartyNameSnapshot, x.Description,
            x.AdjustedPrincipal(), x.PaidAmount(), x.Outstanding(), x.TransactionDateUtc,
            x.DueDateUtc, x.PaymentStatus())).OrderByDescending(x => x.TransactionDateUtc).ToList();
    }

    private async Task<List<PaymentReportRow>> GetPaymentRows(DebtDirection direction, ReportDateQuery dates, CancellationToken ct)
    {
        if (!ValidateDates(dates)) return [];
        var query = db.Payments.Where(x => x.BusinessId == current.BusinessId && !x.IsReversed
            && x.DebtTransaction.Direction == direction);
        if (dates.FromUtc.HasValue) query = query.Where(x => x.PaidAtUtc >= dates.FromUtc.Value);
        if (dates.ToUtc.HasValue) query = query.Where(x => x.PaidAtUtc <= dates.ToUtc.Value);
        var payments = await query.Include(x => x.DebtTransaction).OrderByDescending(x => x.PaidAtUtc).ToListAsync(ct);
        return payments.Select(x => new PaymentReportRow(x.Id, x.DebtTransactionId,
            x.DebtTransaction.CounterpartyNameSnapshot, direction.ToString(), x.Amount, x.PaidAtUtc, x.Reference)).ToList();
    }

    private static bool ValidateDates(ReportDateQuery dates) =>
        !dates.FromUtc.HasValue || !dates.ToUtc.HasValue || dates.FromUtc.Value <= dates.ToUtc.Value;

    private static string ToCsv<T>(IReadOnlyList<T> rows)
    {
        if (rows.Count == 0) return "No records\r\n";
        var properties = typeof(T).GetProperties();
        var builder = new StringBuilder();
        builder.AppendLine(string.Join(",", properties.Select(x => Csv(x.Name, false))));
        foreach (var row in rows)
            builder.AppendLine(string.Join(",", properties.Select(property =>
            {
                var value = Convert.ToString(property.GetValue(row), CultureInfo.InvariantCulture) ?? string.Empty;
                return Csv(value, property.PropertyType == typeof(string));
            })));
        return builder.ToString();
    }

    private static string Csv(string value, bool formulaSafe)
    {
        if (formulaSafe && value.Length > 0 && value[0] is '=' or '+' or '-' or '@' or '\t' or '\r')
            value = "'" + value;
        return $"\"{value.Replace("\"", "\"\"")}\"";
    }
}
