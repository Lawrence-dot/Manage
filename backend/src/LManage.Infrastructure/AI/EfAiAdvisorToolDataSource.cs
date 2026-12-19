
using System.Linq.Expressions;
using LManage.Application.Abstractions;
using LManage.Application.Features.AiAdvisor.Tools;
using LManage.Domain.Entities;
using LManage.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace LManage.Infrastructure.AI;

public sealed class EfAiAdvisorToolDataSource : IAiAdvisorToolDataSource
{
    private readonly IAppDbContext _context;

    public EfAiAdvisorToolDataSource(IAppDbContext context)
    {
        _context = context;
    }

    // =========================================================
    // 1. FINANCIAL SUMMARY
    // =========================================================

    public async Task<object?> GetFinancialSummaryAsync(
        Guid businessId,
        DateOnly? fromDate,
        DateOnly? toDate,
        CancellationToken cancellationToken)
    {
        ValidateDateRange(fromDate, toDate);

        var debts = await GetDebtBalancesAsync(
            businessId,
            cancellationToken);

        var receivables = debts
            .Where(x => x.Direction == DebtDirection.Receivable)
            .ToList();

        var payables = debts
            .Where(x => x.Direction == DebtDirection.Payable)
            .ToList();

        var paymentsQuery = _context.Payments
            .AsNoTracking()
            .Where(x =>
                x.BusinessId == businessId &&
                !x.IsReversed &&
                x.DebtTransaction != null &&
                !x.DebtTransaction.IsReversed &&
                x.DebtTransaction.Direction == DebtDirection.Receivable);

        paymentsQuery = ApplyDateRange(
            paymentsQuery,
            x => x.PaidAtUtc,
            fromDate,
            toDate);

        var paymentsReceived = await paymentsQuery
            .SumAsync(
                x => (decimal?)x.Amount,
                cancellationToken) ?? 0m;

        var transactionsQuery = _context.DebtTransactions
            .AsNoTracking()
            .Where(x =>
                x.BusinessId == businessId &&
                !x.IsReversed);

        transactionsQuery = ApplyDateRange(
            transactionsQuery,
            x => x.TransactionDateUtc,
            fromDate,
            toDate);

        var periodTransactions = await transactionsQuery
            .GroupBy(x => x.Direction)
            .Select(g => new
            {
                Direction = g.Key,
                Total = g.Sum(x => x.Amount),
                Count = g.Count()
            })
            .ToListAsync(cancellationToken);

        var totalReceivables = receivables.Sum(x => x.Outstanding);
        var totalPayables = payables.Sum(x => x.Outstanding);

        return new
        {
            AsOfUtc = DateTime.UtcNow,

            Period = new
            {
                FromDate = fromDate,
                ToDate = toDate
            },

            Receivables = new
            {
                TotalOutstanding = totalReceivables,
                DebtCount = receivables.Count,
                CustomerCount = receivables
                    .Where(x => x.CustomerId.HasValue)
                    .Select(x => x.CustomerId)
                    .Distinct()
                    .Count()
            },

            Payables = new
            {
                TotalOutstanding = totalPayables,
                DebtCount = payables.Count
            },

            NetPosition = totalReceivables - totalPayables,

            PeriodActivity = new
            {
                CreditCreated = periodTransactions
                    .Where(x => x.Direction == DebtDirection.Receivable)
                    .Sum(x => x.Total),

                PayablesCreated = periodTransactions
                    .Where(x => x.Direction == DebtDirection.Payable)
                    .Sum(x => x.Total),

                PaymentsReceived = paymentsReceived
            }
        };
    }

    // =========================================================
    // 2. TOP DEBTORS
    // =========================================================

    public async Task<object?> GetTopDebtorsAsync(
        Guid businessId,
        int take,
        CancellationToken cancellationToken)
    {
        ValidateTake(take);

        var debts = await GetDebtBalancesAsync(
            businessId,
            cancellationToken);

        var result = debts
            .Where(x =>
                x.Direction == DebtDirection.Receivable &&
                x.CustomerId.HasValue &&
                x.Outstanding > 0)
            .GroupBy(x => new
            {
                x.CustomerId,
                x.CounterpartyName
            })
            .Select(g => new
            {
                CustomerName = g.Key.CounterpartyName,
                CustomerPhoneNumber = g.Select(x => x.CounterpartyPhoneNumber).FirstOrDefault(),
                OutstandingBalance = g.Sum(x => x.Outstanding),
                OutstandingDebtCount = g.Count(),
                OldestDebtDate = g.Min(x => x.TransactionDateUtc)
            })
            .OrderByDescending(x => x.OutstandingBalance)
            .Take(take)
            .ToList();

        return new
        {
            Count = result.Count,
            Customers = result
        };
    }

    // =========================================================
    // 3. OVERDUE DEBTS
    // =========================================================

    public async Task<object?> GetOverdueDebtsAsync(
        Guid businessId,
        int take,
        CancellationToken cancellationToken)
    {
        ValidateTake(take);

        var now = DateTime.UtcNow;

        var debts = await GetDebtBalancesAsync(
            businessId,
            cancellationToken);

        var result = debts
            .Where(x =>
                x.DueDateUtc.HasValue &&
                x.DueDateUtc.Value < now &&
                x.Outstanding > 0)
            .OrderBy(x => x.DueDateUtc)
            .Take(take)
            .Select(x => new
            {
                x.Direction,
                CounterpartyName = x.CounterpartyName,
                CounterpartyPhoneNumber = x.CounterpartyPhoneNumber,
                OriginalAmount = x.Amount,
                x.TotalAdjustments,
                x.TotalPayments,
                x.Outstanding,
                x.TransactionDateUtc,
                x.DueDateUtc,
                DaysOverdue = (now.Date - x.DueDateUtc!.Value.Date).Days
            })
            .ToList();

        return new
        {
            AsOfUtc = now,
            Count = result.Count,
            Debts = result
        };
    }

    // =========================================================
    // 4. CUSTOMER DEBT DETAILS
    // =========================================================

    public async Task<object?> GetCustomerDebtDetailsAsync(
        Guid businessId,
        string customerName,
        string? phoneNumber,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(customerName))
        {
            throw new ArgumentException(
                "Customer name is required.");
        }

        var customerMatches = await FindCustomersByNameAsync(
            businessId,
            customerName,
            phoneNumber,
            cancellationToken);

        if (customerMatches.Count == 0)
        {
            return new { Found = false, Message = "No matching customer was found." };
        }

        if (customerMatches.Count > 1)
        {
            return new
            {
                Found = false,
                RequiresDisambiguation = true,
                Message = "More than one customer has this name. Ask the user to select the correct phone number.",
                Matches = customerMatches.Select(x => new { x.Name, x.PhoneNumber }).ToList()
            };
        }

        var customer = customerMatches[0];

        var debts = await GetDebtBalancesAsync(
            businessId,
            cancellationToken);

        var customerDebts = debts
            .Where(x =>
                x.CustomerId == customer.Id &&
                x.Direction == DebtDirection.Receivable)
            .ToList();

        var debtIds = customerDebts
            .Select(x => x.DebtId)
            .ToList();

        var paymentHistory = await _context.Payments
            .AsNoTracking()
            .Where(x =>
                x.BusinessId == businessId &&
                debtIds.Contains(x.DebtTransactionId) &&
                !x.IsReversed &&
                x.DebtTransaction != null &&
                !x.DebtTransaction.IsReversed)
            .OrderByDescending(x => x.PaidAtUtc)
            .Select(x => new
            {
                x.Amount,
                x.PaidAtUtc,
                x.Reference,
                x.Notes
            })
            .ToListAsync(cancellationToken);

        var debtDetails = customerDebts
            .Select(x => new
            {
                x.Amount,
                x.TotalAdjustments,
                x.TotalPayments,
                x.Outstanding,
                x.TransactionDateUtc,
                x.DueDateUtc
            })
            .ToList();

        return new
        {
            Found = true,

            Customer = new
            {
                customer.Name,
                customer.PhoneNumber,
                customer.CreditLimit
            },

            TotalOutstanding = customerDebts.Sum(x => x.Outstanding),
            TotalOriginalDebt = customerDebts.Sum(x => x.Amount),
            TotalPayments = customerDebts.Sum(x => x.TotalPayments),
            DebtCount = customerDebts.Count,

            Debts = debtDetails,
            PaymentHistory = paymentHistory
        };
    }

    public async Task<object?> GetCustomerCreditProfileAsync(
        Guid businessId,
        string customerName,
        string? phoneNumber,
        CancellationToken cancellationToken)
        {
            if (string.IsNullOrWhiteSpace(customerName))
            {
                throw new ArgumentException("Customer name is required.");
            }

            var customerMatches = await FindCustomersByNameAsync(
                businessId,
                customerName,
                phoneNumber,
                cancellationToken);

            if (customerMatches.Count == 0)
            {
                return new { Found = false, Message = "No matching customer was found." };
            }

            if (customerMatches.Count > 1)
            {
                return new
                {
                    Found = false,
                    RequiresDisambiguation = true,
                    Message = "More than one customer has this name. Ask the user to select the correct phone number.",
                    Matches = customerMatches.Select(x => new { x.Name, x.PhoneNumber }).ToList()
                };
            }

            var customer = customerMatches[0];

            var allDebts = await GetDebtBalancesAsync(
                businessId,
                cancellationToken);

            var customerDebts = allDebts
                .Where(x =>
                    x.CustomerId == customer.Id &&
                    x.Direction == DebtDirection.Receivable)
                .ToList();

            var debtIds = customerDebts
                .Select(x => x.DebtId)
                .ToList();

            var payments = await _context.Payments
                .AsNoTracking()
                .Where(x =>
                    x.BusinessId == businessId &&
                    debtIds.Contains(x.DebtTransactionId) &&
                    !x.IsReversed &&
                    x.DebtTransaction != null &&
                    !x.DebtTransaction.IsReversed)
                .Select(x => new
                {
                    x.DebtTransactionId,
                    x.Amount,
                    x.PaidAtUtc
                })
                .ToListAsync(cancellationToken);

            var paymentsByDebt = payments
                .GroupBy(x => x.DebtTransactionId)
                .ToDictionary(
                    g => g.Key,
                    g => g.OrderBy(x => x.PaidAtUtc).ToList());

            var now = DateTime.UtcNow;

            var fullyRepaid = customerDebts
                .Where(x =>
                    x.Outstanding <= 0m &&
                    x.TotalPayments > 0m)
                .ToList();

            var partiallyPaid = customerDebts
                .Where(x =>
                    x.Outstanding > 0m &&
                    x.TotalPayments > 0m)
                .ToList();

            var unpaid = customerDebts
                .Where(x =>
                    x.Outstanding > 0m &&
                    x.TotalPayments <= 0m)
                .ToList();

            var overdue = customerDebts
                .Where(x =>
                    x.Outstanding > 0m &&
                    x.DueDateUtc.HasValue &&
                    x.DueDateUtc.Value < now)
                .ToList();

            var paidOnTime = 0;
            var paidLate = 0;

            foreach (var debt in fullyRepaid)
            {
                if (!debt.DueDateUtc.HasValue)
                    continue;

                if (!paymentsByDebt.TryGetValue(debt.DebtId, out var debtPayments))
                    continue;

                var lastPaymentDate = debtPayments.Max(x => x.PaidAtUtc);

                if (lastPaymentDate <= debt.DueDateUtc.Value)
                {
                    paidOnTime++;
                }
                else
                {
                    paidLate++;
                }
            }

            var repaymentCoverage = customerDebts.Sum(x =>
                Math.Max(0m, x.Amount + x.TotalAdjustments));

            var totalPayments = customerDebts.Sum(x => x.TotalPayments);

            var repaymentRate = repaymentCoverage > 0m
                ? Math.Min(100m, totalPayments / repaymentCoverage * 100m)
                : 0m;

            var debtHistory = customerDebts
                .OrderByDescending(x => x.TransactionDateUtc)
                .Select(x =>
                {
                    var debtPayments = paymentsByDebt.GetValueOrDefault(x.DebtId) ?? [];

                    var status = x.Outstanding <= 0m
                        ? "Paid"
                        : x.DueDateUtc.HasValue && x.DueDateUtc.Value < now
                            ? "Overdue"
                            : x.TotalPayments > 0m
                                ? "PartiallyPaid"
                                : "Unpaid";

                    return new
                    {
                        OriginalAmount = x.Amount,
                        x.TotalAdjustments,
                        AmountPaid = x.TotalPayments,
                        x.Outstanding,
                        x.TransactionDateUtc,
                        x.DueDateUtc,
                        Status = status,
                        PaymentCount = debtPayments.Count,
                        LastPaymentDateUtc = debtPayments
                            .Select(p => (DateTime?)p.PaidAtUtc)
                            .Max()
                    };
                })
                .ToList();

            return new
            {
                Found = true,

                Customer = new
                {
                    customer.Name,
                    customer.PhoneNumber,
                    customer.CreditLimit
                },

                CreditSummary = new
                {
                    TotalCreditTransactions = customerDebts.Count,
                    TotalCreditIssued = customerDebts.Sum(x =>
                        Math.Max(0m, x.Amount + x.TotalAdjustments)),
                    TotalPayments = totalPayments,
                    OutstandingBalance = customerDebts.Sum(x => x.Outstanding),
                    RepaymentRate = Math.Round(repaymentRate, 2)
                },

                RepaymentBehaviour = new
                {
                    FullyRepaidTransactions = fullyRepaid.Count,
                    PartiallyPaidTransactions = partiallyPaid.Count,
                    UnpaidTransactions = unpaid.Count,
                    OverdueTransactions = overdue.Count,
                    PaidOnTimeTransactions = paidOnTime,
                    PaidLateTransactions = paidLate,
                    TotalPaymentRecords = payments.Count
                },

                DebtHistory = debtHistory,

                AssessmentGuidance = new
                {
                    Message = "Assess repayment behaviour using recorded transactions only.",
                    Limitations = new[]
                    {
                        "A repayment history does not guarantee future repayment.",
                        "Transactions without due dates cannot be assessed for timeliness.",
                        "An outstanding balance does not automatically mean a customer is unreliable."
                    }
                }
            };
        }
    // =========================================================
    // 5. CASH FLOW SUMMARY
    // =========================================================

    public async Task<object?> GetCashFlowSummaryAsync(
        Guid businessId,
        DateOnly? fromDate,
        DateOnly? toDate,
        CancellationToken cancellationToken)
    {
        ValidateDateRange(fromDate, toDate);

        var transactionsQuery = _context.DebtTransactions
            .AsNoTracking()
            .Where(x =>
                x.BusinessId == businessId &&
                !x.IsReversed);

        transactionsQuery = ApplyDateRange(
            transactionsQuery,
            x => x.TransactionDateUtc,
            fromDate,
            toDate);

        var transactions = await transactionsQuery
            .Select(x => new
            {
                x.Direction,
                x.Amount,
                x.TransactionDateUtc
            })
            .ToListAsync(cancellationToken);

        var paymentsQuery = _context.Payments
            .AsNoTracking()
            .Where(x =>
                x.BusinessId == businessId &&
                !x.IsReversed &&
                x.DebtTransaction != null &&
                !x.DebtTransaction.IsReversed);

        paymentsQuery = ApplyDateRange(
            paymentsQuery,
            x => x.PaidAtUtc,
            fromDate,
            toDate);

        var payments = await paymentsQuery
            .Select(x => new
            {
                x.Amount,
                x.PaidAtUtc,
                Direction = x.DebtTransaction!.Direction
            })
            .ToListAsync(cancellationToken);

        var creditCreated = transactions
            .Where(x => x.Direction == DebtDirection.Receivable)
            .Sum(x => x.Amount);

        var payablesCreated = transactions
            .Where(x => x.Direction == DebtDirection.Payable)
            .Sum(x => x.Amount);

        var paymentsReceived = payments
            .Where(x => x.Direction == DebtDirection.Receivable)
            .Sum(x => x.Amount);

        var paymentsMade = payments
            .Where(x => x.Direction == DebtDirection.Payable)
            .Sum(x => x.Amount);

        var dailyActivity = transactions
            .Select(x => new
            {
                Date = DateOnly.FromDateTime(x.TransactionDateUtc),
                CreditCreated = x.Direction == DebtDirection.Receivable
                    ? x.Amount : 0m,
                PayablesCreated = x.Direction == DebtDirection.Payable
                    ? x.Amount : 0m,
                PaymentsReceived = 0m,
                PaymentsMade = 0m
            })
            .Concat(payments.Select(x => new
            {
                Date = DateOnly.FromDateTime(x.PaidAtUtc),
                CreditCreated = 0m,
                PayablesCreated = 0m,
                PaymentsReceived = x.Direction == DebtDirection.Receivable
                    ? x.Amount : 0m,
                PaymentsMade = x.Direction == DebtDirection.Payable
                    ? x.Amount : 0m
            }))
            .GroupBy(x => x.Date)
            .OrderBy(x => x.Key)
            .Select(g => new
            {
                Date = g.Key,
                CreditCreated = g.Sum(x => x.CreditCreated),
                PayablesCreated = g.Sum(x => x.PayablesCreated),
                PaymentsReceived = g.Sum(x => x.PaymentsReceived),
                PaymentsMade = g.Sum(x => x.PaymentsMade)
            })
            .ToList();

        return new
        {
            Period = new
            {
                FromDate = fromDate,
                ToDate = toDate
            },

            Totals = new
            {
                CreditCreated = creditCreated,
                PayablesCreated = payablesCreated,
                PaymentsReceived = paymentsReceived,
                PaymentsMade = paymentsMade
            },

            DailyActivity = dailyActivity
        };
    }

    

    private async Task<List<Customer>> FindCustomersByNameAsync(
        Guid businessId,
        string customerName,
        string? phoneNumber,
        CancellationToken cancellationToken)
    {
        var normalizedName = customerName.Trim().ToLower();

        var matches = await _context.Customers
            .AsNoTracking()
            .Where(x => x.BusinessId == businessId && x.Name.ToLower() == normalizedName)
            .ToListAsync(cancellationToken);

        if (string.IsNullOrWhiteSpace(phoneNumber))
            return matches;

        var normalizedPhone = NormalizePhoneNumber(phoneNumber);
        return matches
            .Where(x => !string.IsNullOrWhiteSpace(x.PhoneNumber) &&
                string.Equals(NormalizePhoneNumber(x.PhoneNumber), normalizedPhone, StringComparison.Ordinal))
            .ToList();
    }

    private static string? NormalizePhoneNumber(string value)
    {
        var compact = new string(value.Where(c => !char.IsWhiteSpace(c) && c != '-' && c != '(' && c != ')' && c != '.').ToArray());
        if (compact.StartsWith("00", StringComparison.Ordinal))
            compact = "+" + compact[2..];
        if (compact.StartsWith('0') && compact.Length == 11 && compact.All(char.IsDigit))
            return "+234" + compact[1..];
        if (compact.StartsWith("234", StringComparison.Ordinal) && compact.Length == 13)
            return "+" + compact;
        if (compact.Length == 10 && compact.All(char.IsDigit))
            return "+234" + compact;
        return compact.StartsWith('+') ? compact : null;
    }

    // =========================================================
    // SHARED DEBT BALANCE CALCULATION
    // =========================================================

    private async Task<List<DebtBalance>> GetDebtBalancesAsync(
        Guid businessId,
        CancellationToken cancellationToken)
    {
        var rows = await _context.DebtTransactions
            .AsNoTracking()
            .Where(x =>
                x.BusinessId == businessId &&
                !x.IsReversed)
            .Select(x => new DebtBalance
            {
                DebtId = x.Id,
                CustomerId = x.CustomerId,
                Direction = x.Direction,

                CounterpartyName = x.Customer != null
                    ? x.Customer.Name
                    : x.CounterpartyNameSnapshot,
                CounterpartyPhoneNumber = x.Customer != null
                    ? x.Customer.PhoneNumber
                    : null,

                Amount = x.Amount,
                TransactionDateUtc = x.TransactionDateUtc,
                DueDateUtc = x.DueDateUtc,

                Payments = x.Payments
                    .Where(p =>
                        p.BusinessId == businessId &&
                        !p.IsReversed)
                    .Sum(p => (decimal?)p.Amount) ?? 0m,

                Increases = x.Adjustments
                    .Where(a =>
                        a.BusinessId == businessId &&
                        !a.IsReversed &&
                        a.Direction == AdjustmentDirection.IncreasePrincipal)
                    .Sum(a => (decimal?)a.Amount) ?? 0m,

                Decreases = x.Adjustments
                    .Where(a =>
                        a.BusinessId == businessId &&
                        !a.IsReversed &&
                        a.Direction == AdjustmentDirection.DecreasePrincipal)
                    .Sum(a => (decimal?)a.Amount) ?? 0m
            })
            .ToListAsync(cancellationToken);

        foreach (var row in rows)
        {
            row.TotalAdjustments = row.Increases - row.Decreases;

            row.Outstanding = Math.Max(
                0m,
                row.Amount + row.TotalAdjustments - row.Payments);
        }

        return rows;
    }

    // =========================================================
    // DATE FILTERING
    // =========================================================

    private static IQueryable<T> ApplyDateRange<T>(
        IQueryable<T> query,
        Expression<Func<T, DateTime>> dateSelector,
        DateOnly? fromDate,
        DateOnly? toDate)
    {
        if (fromDate.HasValue)
        {
            var start = fromDate.Value.ToDateTime(
                TimeOnly.MinValue,
                DateTimeKind.Utc);

            query = query.Where(
                BuildDatePredicate(dateSelector, start, true));
        }

        if (toDate.HasValue)
        {
            var endExclusive = toDate.Value.AddDays(1).ToDateTime(
                TimeOnly.MinValue,
                DateTimeKind.Utc);

            query = query.Where(
                BuildDatePredicate(dateSelector, endExclusive, false));
        }

        return query;
    }

    private static Expression<Func<T, bool>> BuildDatePredicate<T>(
        Expression<Func<T, DateTime>> selector,
        DateTime value,
        bool greaterThanOrEqual)
    {
        var comparison = greaterThanOrEqual
            ? Expression.GreaterThanOrEqual(
                selector.Body,
                Expression.Constant(value))
            : Expression.LessThan(
                selector.Body,
                Expression.Constant(value));

        return Expression.Lambda<Func<T, bool>>(
            comparison,
            selector.Parameters);
    }

    // =========================================================
    // VALIDATION
    // =========================================================

    private static void ValidateDateRange(
        DateOnly? fromDate,
        DateOnly? toDate)
    {
        if (fromDate.HasValue &&
            toDate.HasValue &&
            fromDate.Value > toDate.Value)
        {
            throw new ArgumentException(
                "fromDate cannot be later than toDate.");
        }
    }

    private static void ValidateTake(int take)
    {
        if (take is < 1 or > 10)
        {
            throw new ArgumentOutOfRangeException(
                nameof(take),
                "Take must be between 1 and 10.");
        }
    }

    // =========================================================
    // INTERNAL MODEL
    // =========================================================

    private sealed class DebtBalance
    {
        public Guid DebtId { get; set; }
        public Guid? CustomerId { get; set; }
        public DebtDirection Direction { get; set; }

        public string CounterpartyName { get; set; } = string.Empty;
        public string? CounterpartyPhoneNumber { get; set; }

        public decimal Amount { get; set; }

        public DateTime TransactionDateUtc { get; set; }
        public DateTime? DueDateUtc { get; set; }

        public decimal Payments { get; set; }
        public decimal Increases { get; set; }
        public decimal Decreases { get; set; }

        public decimal TotalAdjustments { get; set; }

        public decimal TotalPayments => Payments;

        public decimal Outstanding { get; set; }
    }
}
