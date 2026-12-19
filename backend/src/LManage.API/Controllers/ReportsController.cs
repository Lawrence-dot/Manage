
using System.Globalization;
using System.Text;
using LManage.API.Helpers;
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
[Route("api/reports")]
public sealed class ReportsController(
    IAppDbContext db,
    ICurrentBusiness current) : ControllerBase
{
    [HttpGet("receivables")]
    public async Task<ActionResult<ReportResponse<DebtReportRow>>> Receivables(
        [FromQuery] ReportDateQuery dates,
        CancellationToken ct)
    {
        if (!ValidateRequest(dates))
            return BadRequest(new
            {
                message = "FromUtc cannot be later than ToUtc. Page must be greater than zero and PageSize must be between 1 and 100."
            });

        var rows = await GetDebtRows(DebtDirection.Receivable, dates, ct);
        var summary = BuildDebtSummary(rows);

        return Ok(CreateResponse("receivables", dates, summary, rows));
    }

    [HttpGet("payables")]
    public async Task<ActionResult<ReportResponse<DebtReportRow>>> Payables(
        [FromQuery] ReportDateQuery dates,
        CancellationToken ct)
    {
        if (!ValidateRequest(dates))
            return BadRequest(new
            {
                message = "FromUtc cannot be later than ToUtc. Page must be greater than zero and PageSize must be between 1 and 100."
            });

        var rows = await GetDebtRows(DebtDirection.Payable, dates, ct);
        var summary = BuildDebtSummary(rows);

        return Ok(CreateResponse("payables", dates, summary, rows));
    }

    [HttpGet("collections")]
    public async Task<ActionResult<ReportResponse<PaymentReportRow>>> Collections(
        [FromQuery] ReportDateQuery dates,
        CancellationToken ct)
    {
        if (!ValidateRequest(dates))
            return BadRequest(new
            {
                message = "FromUtc cannot be later than ToUtc. Page must be greater than zero and PageSize must be between 1 and 100."
            });

        var rows = await GetPaymentRows(DebtDirection.Receivable, dates, ct);

        var summary = new ReportSummary
        {
            TotalCollected = rows.Sum(x => x.Amount),
            Count = rows.Count,
            UniqueCustomers = rows
                .Where(x => x.CounterpartyId.HasValue)
                .Select(x => x.CounterpartyId!.Value)
                .Distinct()
                .Count()
        };

        return Ok(CreateResponse("collections", dates, summary, rows));
    }

    [HttpGet("supplier-payments")]
    public async Task<ActionResult<ReportResponse<PaymentReportRow>>> SupplierPayments(
        [FromQuery] ReportDateQuery dates,
        CancellationToken ct)
    {
        if (!ValidateRequest(dates))
            return BadRequest(new
            {
                message = "FromUtc cannot be later than ToUtc. Page must be greater than zero and PageSize must be between 1 and 100."
            });

        var rows = await GetPaymentRows(DebtDirection.Payable, dates, ct);

        var summary = new ReportSummary
        {
            TotalPaid = rows.Sum(x => x.Amount),
            Count = rows.Count,
            UniqueSuppliers = rows
                .Where(x => x.CounterpartyId.HasValue)
                .Select(x => x.CounterpartyId!.Value)
                .Distinct()
                .Count()
        };

        return Ok(CreateResponse("supplier-payments", dates, summary, rows));
    }

    [HttpGet("overdue")]
    public async Task<ActionResult<ReportResponse<DebtReportRow>>> Overdue(
        [FromQuery] ReportDateQuery dates,
        CancellationToken ct)
    {
        if (!ValidateRequest(dates))
            return BadRequest(new
            {
                message = "FromUtc cannot be later than ToUtc. Page must be greater than zero and PageSize must be between 1 and 100."
            });

        var rows = GetOverdueRows(
            await GetDebtRows(null, dates, ct));

        var summary = BuildOverdueSummary(rows);

        return Ok(CreateResponse("overdue", dates, summary, rows));
    }

    [HttpGet("customer-performance")]
    public async Task<ActionResult<ReportResponse<CustomerPerformanceReportRow>>> CustomerPerformance(
        [FromQuery] ReportDateQuery dates,
        CancellationToken ct)
    {
        if (!ValidateRequest(dates))
            return BadRequest(new
            {
                message = "FromUtc cannot be later than ToUtc. Page must be greater than zero and PageSize must be between 1 and 100."
            });

        var rows = await GetCustomerPerformanceRows(dates, ct);

        var summary = BuildCustomerPerformanceSummary(rows);

        return Ok(CreateResponse("customer-performance", dates, summary, rows));
    }

    [HttpGet("cash-flow")]
    public async Task<ActionResult<ReportResponse<CashFlowReportRow>>> CashFlow(
        [FromQuery] ReportDateQuery dates,
        CancellationToken ct)
    {
        if (!ValidateRequest(dates))
            return BadRequest(new
            {
                message = "FromUtc cannot be later than ToUtc. Page must be greater than zero and PageSize must be between 1 and 100."
            });

        var rows = await GetCashFlowRows(dates, ct);

        var summary = BuildCashFlowSummary(rows);

        return Ok(CreateResponse("cash-flow", dates, summary, rows));
    }

    // Existing CSV export.
    [HttpGet("{reportType}/export")]
    public async Task<IActionResult> Export(
        string reportType,
        [FromQuery] ReportDateQuery dates,
        CancellationToken ct)
    {
        if (!ValidateRequest(dates))
            return BadRequest(new
            {
                message = "FromUtc cannot be later than ToUtc. Page must be greater than zero and PageSize must be between 1 and 100."
            });

        var normalizedType = reportType.Trim().ToLowerInvariant();

        string csv;

        switch (normalizedType)
        {
            case "receivables":
            {
                var rows = await GetDebtRows(DebtDirection.Receivable, dates, ct);
                csv = ToCsv(rows);
                break;
            }

            case "payables":
            {
                var rows = await GetDebtRows(DebtDirection.Payable, dates, ct);
                csv = ToCsv(rows);
                break;
            }

            case "overdue":
            {
                var rows = GetOverdueRows(
                    await GetDebtRows(null, dates, ct));

                csv = ToCsv(rows);
                break;
            }

            case "collections":
            {
                var rows = await GetPaymentRows(DebtDirection.Receivable, dates, ct);
                csv = ToCsv(rows);
                break;
            }

            case "supplier-payments":
            {
                var rows = await GetPaymentRows(DebtDirection.Payable, dates, ct);
                csv = ToCsv(rows);
                break;
            }

            case "customer-performance":
            {
                var rows = await GetCustomerPerformanceRows(dates, ct);
                csv = ToCsv(rows);
                break;
            }

            case "cash-flow":
            {
                var rows = await GetCashFlowRows(dates, ct);
                csv = ToCsv(rows);
                break;
            }

            default:
                return BadRequest(new
                {
                    message = "Unsupported report type. Supported: receivables, payables, overdue, collections, supplier-payments, customer-performance, cash-flow."
                });
        }

        var bytes = new UTF8Encoding(true).GetBytes(csv);

        return File(
            bytes,
            "text/csv; charset=utf-8",
            $"lmanage-{normalizedType}-{DateTime.UtcNow:yyyyMMddHHmmss}.csv");
    }

    // PDF export for all report types.
    [HttpGet("{reportType}/export/pdf")]
    public async Task<IActionResult> ExportPdf(
        string reportType,
        [FromQuery] ReportDateQuery dates,
        CancellationToken ct)
    {
        if (!ValidateRequest(dates))
            return BadRequest(new
            {
                message = "FromUtc cannot be later than ToUtc. Page must be greater than zero and PageSize must be between 1 and 100."
            });

        var normalizedType = reportType.Trim().ToLowerInvariant();

        switch (normalizedType)
        {
            case "receivables":
            {
                var rows = await GetDebtRows(
                    DebtDirection.Receivable, dates, ct);

                return await CreatePdfFile(
                    "Receivables Report",
                    normalizedType,
                    dates,
                    BuildDebtSummary(rows),
                    rows,
                    ct);
            }

            case "payables":
            {
                var rows = await GetDebtRows(
                    DebtDirection.Payable, dates, ct);

                return await CreatePdfFile(
                    "Payables Report",
                    normalizedType,
                    dates,
                    BuildDebtSummary(rows),
                    rows,
                    ct);
            }

            case "collections":
            {
                var rows = await GetPaymentRows(
                    DebtDirection.Receivable, dates, ct);

                var summary = new ReportSummary
                {
                    TotalCollected = rows.Sum(x => x.Amount),
                    Count = rows.Count,
                    UniqueCustomers = rows
                        .Where(x => x.CounterpartyId.HasValue)
                        .Select(x => x.CounterpartyId!.Value)
                        .Distinct()
                        .Count()
                };

                return await CreatePdfFile(
                    "Collections Report",
                    normalizedType,
                    dates,
                    summary,
                    rows,
                    ct);
            }

            case "supplier-payments":
            {
                var rows = await GetPaymentRows(
                    DebtDirection.Payable, dates, ct);

                var summary = new ReportSummary
                {
                    TotalPaid = rows.Sum(x => x.Amount),
                    Count = rows.Count,
                    UniqueSuppliers = rows
                        .Where(x => x.CounterpartyId.HasValue)
                        .Select(x => x.CounterpartyId!.Value)
                        .Distinct()
                        .Count()
                };

                return await CreatePdfFile(
                    "Supplier Payments Report",
                    normalizedType,
                    dates,
                    summary,
                    rows,
                    ct);
            }

            case "overdue":
            {
                var rows = GetOverdueRows(
                    await GetDebtRows(null, dates, ct));

                return await CreatePdfFile(
                    "Overdue Report",
                    normalizedType,
                    dates,
                    BuildOverdueSummary(rows),
                    rows,
                    ct);
            }

            case "customer-performance":
            {
                var rows = await GetCustomerPerformanceRows(dates, ct);

                return await CreatePdfFile(
                    "Customer Performance Report",
                    normalizedType,
                    dates,
                    BuildCustomerPerformanceSummary(rows),
                    rows,
                    ct);
            }

            case "cash-flow":
            {
                var rows = await GetCashFlowRows(dates, ct);

                return await CreatePdfFile(
                    "Cash Flow Report",
                    normalizedType,
                    dates,
                    BuildCashFlowSummary(rows),
                    rows,
                    ct);
            }

            default:
                return BadRequest(new
                {
                    message = "Unsupported report type. Supported: receivables, payables, overdue, collections, supplier-payments, customer-performance, cash-flow."
                });
        }
    }

    private async Task<IActionResult> CreatePdfFile<T>(
        string title,
        string reportType,
        ReportDateQuery dates,
        ReportSummary summary,
        IReadOnlyList<T> rows,
        CancellationToken ct)
    {
        var business = await db.Businesses
            .AsNoTracking()
            .FirstOrDefaultAsync(
                x => x.Id == current.BusinessId,
                ct);

        if (business is null)
            return NotFound(new { message = "Business not found." });

        var summaryText = string.Join(
            " | ",
            typeof(ReportSummary)
                .GetProperties()
                .Select(property =>
                {
                    var value = property.GetValue(summary);

                    if (value is null)
                        return null;

                    var formatted = value switch
                    {
                        decimal amount => amount.ToString(
                            "N2",
                            CultureInfo.InvariantCulture),

                        _ => Convert.ToString(
                            value,
                            CultureInfo.InvariantCulture)
                    };

                    return $"{property.Name}: {formatted}";
                })
                .Where(x => !string.IsNullOrWhiteSpace(x)));

        if (string.IsNullOrWhiteSpace(summaryText))
            summaryText = "No summary available.";

        var pdf = LManagePdfService.Generate(
            title,
            business,
            dates.FromUtc,
            dates.ToUtc,
            summaryText,
            rows);

        return File(
            pdf,
            "application/pdf",
            $"lmanage-{reportType}-{DateTime.UtcNow:yyyyMMddHHmmss}.pdf");
    }

    private async Task<List<DebtReportRow>> GetDebtRows(
        DebtDirection? direction,
        ReportDateQuery dates,
        CancellationToken ct)
    {
        var query = db.DebtTransactions
            .Where(x =>
                x.BusinessId == current.BusinessId
                && !x.IsReversed);

        if (direction.HasValue)
        {
            query = query.Where(x => x.Direction == direction.Value);
        }

        if (dates.FromUtc.HasValue)
        {
            query = query.Where(x =>
                x.TransactionDateUtc >= dates.FromUtc.Value);
        }

        if (dates.ToUtc.HasValue)
        {
            query = query.Where(x =>
                x.TransactionDateUtc <= dates.ToUtc.Value);
        }

        var debts = await query
            .Include(x => x.Payments)
            .Include(x => x.Adjustments)
            .ToListAsync(ct);

        var now = DateTime.UtcNow;

        return debts
            .Select(x =>
            {
                var outstanding = x.Outstanding();

                var daysOverdue =
                    outstanding > 0m
                    && x.DueDateUtc.HasValue
                    && x.DueDateUtc.Value < now
                        ? Math.Max(
                            1,
                            (int)Math.Floor(
                                (now - x.DueDateUtc.Value).TotalDays))
                        : (int?)null;

                return new DebtReportRow(
                    x.Id,
                    x.CounterpartyNameSnapshot,
                    x.Description,
                    x.AdjustedPrincipal(),
                    x.PaidAmount(),
                    outstanding,
                    x.TransactionDateUtc,
                    x.DueDateUtc,
                    x.PaymentStatus())
                {
                    CounterpartyId =
                        x.Direction == DebtDirection.Receivable
                            ? x.CustomerId
                            : x.SupplierId,
                    Direction = x.Direction.ToString(),
                    DaysOverdue = daysOverdue
                };
            })
            .OrderByDescending(x => x.TransactionDateUtc)
            .ToList();
    }

    private async Task<List<PaymentReportRow>> GetPaymentRows(
        DebtDirection direction,
        ReportDateQuery dates,
        CancellationToken ct)
    {
        var query = db.Payments
            .Where(x =>
                x.BusinessId == current.BusinessId
                && !x.IsReversed
                && !x.DebtTransaction.IsReversed
                && x.DebtTransaction.Direction == direction);

        if (dates.FromUtc.HasValue)
        {
            query = query.Where(x =>
                x.PaidAtUtc >= dates.FromUtc.Value);
        }

        if (dates.ToUtc.HasValue)
        {
            query = query.Where(x =>
                x.PaidAtUtc <= dates.ToUtc.Value);
        }

        var payments = await query
            .Include(x => x.DebtTransaction)
            .OrderByDescending(x => x.PaidAtUtc)
            .ToListAsync(ct);

        return payments
            .Select(x => new PaymentReportRow(
                x.Id,
                x.DebtTransactionId,
                x.DebtTransaction.CounterpartyNameSnapshot,
                direction.ToString(),
                x.Amount,
                x.PaidAtUtc,
                x.Reference)
            {
                CounterpartyId =
                    direction == DebtDirection.Receivable
                        ? x.DebtTransaction.CustomerId
                        : x.DebtTransaction.SupplierId,
                Description = x.DebtTransaction.Description
            })
            .ToList();
    }

    private async Task<List<CustomerPerformanceReportRow>>
        GetCustomerPerformanceRows(
            ReportDateQuery dates,
            CancellationToken ct)
    {
        var customers = await db.Customers
            .Where(x => x.BusinessId == current.BusinessId)
            .Include(x => x.DebtTransactions)
                .ThenInclude(x => x.Payments)
            .Include(x => x.DebtTransactions)
                .ThenInclude(x => x.Adjustments)
            .ToListAsync(ct);

        var customerIds = customers
            .Select(x => x.Id)
            .ToList();

        var latestScores = customerIds.Count == 0
            ? new Dictionary<Guid, LManage.Domain.Entities.CreditScoreHistory>()
            : await db.CreditScoreHistories
                .AsNoTracking()
                .Where(x =>
                    x.BusinessId == current.BusinessId
                    && customerIds.Contains(x.CustomerId))
                .GroupBy(x => x.CustomerId)
                .Select(group => group
                    .OrderByDescending(x => x.CreatedAtUtc)
                    .First())
                .ToDictionaryAsync(x => x.CustomerId, ct);

        bool IsWithinPeriod(DateTime value)
        {
            return (!dates.FromUtc.HasValue
                    || value >= dates.FromUtc.Value)
                && (!dates.ToUtc.HasValue
                    || value <= dates.ToUtc.Value);
        }

        var now = DateTime.UtcNow;

        return customers
            .Select(customer =>
            {
                var debts = customer.DebtTransactions
                    .Where(x =>
                        x.Direction == DebtDirection.Receivable
                        && !x.IsReversed)
                    .ToList();

                var activeDebts = debts
                    .Where(x =>
                        IsWithinPeriod(x.TransactionDateUtc)
                        || x.Payments.Any(payment =>
                            !payment.IsReversed
                            && IsWithinPeriod(payment.PaidAtUtc)))
                    .ToList();

                var paymentsInPeriod = activeDebts
                    .SelectMany(x => x.Payments)
                    .Where(payment =>
                        !payment.IsReversed
                        && IsWithinPeriod(payment.PaidAtUtc))
                    .ToList();

                var creditGivenInPeriod = activeDebts
                    .Where(x => IsWithinPeriod(x.TransactionDateUtc))
                    .Sum(x => x.AdjustedPrincipal());

                var paidInPeriod = paymentsInPeriod
                    .Sum(x => x.Amount);

                var totalCredit = debts
                    .Sum(x => x.AdjustedPrincipal());

                var totalPaid = debts
                    .Sum(x => x.PaidAmount());

                var outstanding = debts
                    .Sum(x => x.Outstanding());

                var maturedDebts = debts
                    .Where(x =>
                        x.DueDateUtc.HasValue
                        && x.DueDateUtc.Value < now)
                    .ToList();

                var onTimeCount = maturedDebts.Count(debt =>
                {
                    var dueDate = debt.DueDateUtc!.Value;

                    var paidByDueDate = debt.Payments
                        .Where(payment =>
                            !payment.IsReversed
                            && payment.PaidAtUtc <= dueDate)
                        .Sum(payment => payment.Amount);

                    return paidByDueDate >= debt.AdjustedPrincipal();
                });

                var repaymentRate = creditGivenInPeriod > 0m
                    ? Math.Round(
                        paidInPeriod / creditGivenInPeriod * 100m,
                        2)
                    : 0m;

                var onTimePaymentRate = maturedDebts.Count > 0
                    ? Math.Round(
                        onTimeCount * 100m / maturedDebts.Count,
                        2)
                    : 0m;

                latestScores.TryGetValue(customer.Id, out var score);

                var activityDates = activeDebts
                    .Select(x => x.TransactionDateUtc)
                    .Concat(paymentsInPeriod.Select(x => x.PaidAtUtc))
                    .ToList();

                DateTime? lastActivityAtUtc =
                    activityDates.Count > 0
                        ? activityDates.Max()
                        : null;

                return new CustomerPerformanceReportRow(
                    customer.Id,
                    customer.Name,
                    activeDebts.Count,
                    totalCredit,
                    totalPaid,
                    Math.Max(0m, outstanding),
                    score?.Score,
                    score?.Grade ?? "NotCalculated")
                {
                    CreditGivenInPeriod = creditGivenInPeriod,
                    PaidInPeriod = paidInPeriod,
                    RepaymentRate = repaymentRate,
                    OnTimePaymentRate = onTimePaymentRate,
                    ScoreUpdatedAtUtc = score?.CreatedAtUtc,
                    LastActivityAtUtc = lastActivityAtUtc
                };
            })
            .Where(x => x.TransactionCount > 0)
            .OrderByDescending(x => x.OutstandingBalance)
            .ToList();
    }

    private async Task<List<CashFlowReportRow>> GetCashFlowRows(
        ReportDateQuery dates,
        CancellationToken ct)
    {
        var from = dates.FromUtc ?? DateTime.UtcNow.AddMonths(-11);
        var to = dates.ToUtc ?? DateTime.UtcNow;

        var debts = await db.DebtTransactions
            .Where(x =>
                x.BusinessId == current.BusinessId
                && !x.IsReversed
                && x.TransactionDateUtc >= from
                && x.TransactionDateUtc <= to)
            .Include(x => x.Adjustments)
            .ToListAsync(ct);

        var payments = await db.Payments
            .Where(x =>
                x.BusinessId == current.BusinessId
                && !x.IsReversed
                && !x.DebtTransaction.IsReversed
                && x.PaidAtUtc >= from
                && x.PaidAtUtc <= to)
            .Include(x => x.DebtTransaction)
            .ToListAsync(ct);

        var start = new DateTime(
            from.Year, from.Month, 1, 0, 0, 0, DateTimeKind.Utc);

        var end = new DateTime(
            to.Year, to.Month, 1, 0, 0, 0, DateTimeKind.Utc);

        var rows = new List<CashFlowReportRow>();

        for (var month = start; month <= end; month = month.AddMonths(1))
        {
            var monthDebts = debts
                .Where(x =>
                    x.TransactionDateUtc.Year == month.Year
                    && x.TransactionDateUtc.Month == month.Month)
                .ToList();

            var monthPayments = payments
                .Where(x =>
                    x.PaidAtUtc.Year == month.Year
                    && x.PaidAtUtc.Month == month.Month)
                .ToList();

            rows.Add(new CashFlowReportRow(
                month.Year,
                month.Month,
                monthPayments
                    .Where(x => x.DebtTransaction.Direction == DebtDirection.Receivable)
                    .Sum(x => x.Amount),
                monthPayments
                    .Where(x => x.DebtTransaction.Direction == DebtDirection.Payable)
                    .Sum(x => x.Amount),
                monthDebts
                    .Where(x => x.Direction == DebtDirection.Receivable)
                    .Sum(x => x.AdjustedPrincipal()),
                monthDebts
                    .Where(x => x.Direction == DebtDirection.Payable)
                    .Sum(x => x.AdjustedPrincipal())));
        }

        return rows;
    }

    private static List<DebtReportRow> GetOverdueRows(
        IReadOnlyList<DebtReportRow> source)
    {
        var now = DateTime.UtcNow;

        return source
            .Where(x =>
                x.OutstandingBalance > 0m
                && x.DueDateUtc.HasValue
                && x.DueDateUtc.Value < now)
            .Select(x => x with
            {
                DaysOverdue = Math.Max(
                    1,
                    (int)Math.Floor(
                        (now - x.DueDateUtc!.Value).TotalDays))
            })
            .OrderByDescending(x => x.DaysOverdue)
            .ToList();
    }

    private static ReportSummary BuildOverdueSummary(
        IReadOnlyList<DebtReportRow> rows)
    {
        return new ReportSummary
        {
            TotalAmount = rows.Sum(x => x.AdjustedPrincipal),
            Count = rows.Count,
            OpenAmount = rows.Sum(x => x.OutstandingBalance),
            PaidAmount = rows.Sum(x => x.AmountPaid),
            OverdueAmount = rows.Sum(x => x.OutstandingBalance),
            TotalDaysOverdue = rows.Sum(
                x => (decimal)(x.DaysOverdue ?? 0)),
            OldestDaysOverdue = rows
                .Select(x => x.DaysOverdue ?? 0)
                .DefaultIfEmpty(0)
                .Max()
        };
    }

    private static ReportSummary BuildCustomerPerformanceSummary(
        IReadOnlyList<CustomerPerformanceReportRow> rows)
    {
        return new ReportSummary
        {
            CustomerCount = rows.Count,
            TotalCreditGiven = rows.Sum(x => x.CreditGivenInPeriod),
            TotalPaidToCustomers = rows.Sum(x => x.PaidInPeriod),
            AverageRepaymentRate = rows.Count == 0
                ? 0m
                : Math.Round(rows.Average(x => x.RepaymentRate), 2)
        };
    }

    private static ReportSummary BuildCashFlowSummary(
        IReadOnlyList<CashFlowReportRow> rows)
    {
        return new ReportSummary
        {
            TotalCreditGiven = rows.Sum(x => x.NewReceivables),
            TotalCreditReceived = rows.Sum(x => x.NewPayables),
            TotalPaymentsReceived = rows.Sum(x => x.CustomerCollections),
            TotalSupplierPayments = rows.Sum(x => x.SupplierPayments)
        };
    }

    private ReportResponse<T> CreateResponse<T>(
        string reportType,
        ReportDateQuery dates,
        ReportSummary summary,
        IReadOnlyList<T> rows)
    {
        var totalCount = rows.Count;

        var items = rows
            .Skip((dates.Page - 1) * dates.PageSize)
            .Take(dates.PageSize)
            .ToList();

        return new ReportResponse<T>(
            reportType,
            dates.FromUtc,
            dates.ToUtc,
            DateTime.UtcNow,
            summary,
            items,
            totalCount);
    }

    private static ReportSummary BuildDebtSummary(
        IReadOnlyList<DebtReportRow> rows)
    {
        var now = DateTime.UtcNow;

        var overdueRows = rows
            .Where(x =>
                x.OutstandingBalance > 0m
                && x.DueDateUtc.HasValue
                && x.DueDateUtc.Value < now)
            .ToList();

        return new ReportSummary
        {
            TotalAmount = rows.Sum(x => x.AdjustedPrincipal),
            Count = rows.Count,
            OpenAmount = rows.Sum(x => x.OutstandingBalance),
            PaidAmount = rows.Sum(x => x.AmountPaid),
            OverdueAmount = overdueRows.Sum(x => x.OutstandingBalance)
        };
    }

    private static bool ValidateRequest(ReportDateQuery dates)
    {
        return dates.Page >= 1
            && dates.PageSize >= 1
            && dates.PageSize <= 100
            && (!dates.FromUtc.HasValue
                || !dates.ToUtc.HasValue
                || dates.FromUtc.Value <= dates.ToUtc.Value);
    }

    private static string ToCsv<T>(IReadOnlyList<T> rows)
    {
        if (rows.Count == 0)
            return "No records\r\n";

        var properties = typeof(T).GetProperties();
        var builder = new StringBuilder();

        builder.AppendLine(
            string.Join(",", properties.Select(x => Csv(x.Name, false))));

        foreach (var row in rows)
        {
            builder.AppendLine(
                string.Join(
                    ",",
                    properties.Select(property =>
                    {
                        var value = Convert.ToString(
                            property.GetValue(row),
                            CultureInfo.InvariantCulture) ?? string.Empty;

                        return Csv(
                            value,
                            property.PropertyType == typeof(string));
                    })));
        }

        return builder.ToString();
    }

    private static string Csv(string value, bool formulaSafe)
    {
        if (formulaSafe
            && value.Length > 0
            && value[0] is '=' or '+' or '-' or '@' or '\t' or '\r')
        {
            value = "'" + value;
        }

        return $"\"{value.Replace("\"", "\"\"")}\"";
    }
}
