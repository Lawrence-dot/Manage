
using System.Linq.Expressions;
using LManage.Application.Abstractions;
using LManage.Application.Features.AiAdvisor.Tools;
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
                CustomerId = g.Key.CustomerId,
                CustomerName = g.Key.CounterpartyName,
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
                x.DebtId,
                x.Direction,
                CounterpartyName = x.CounterpartyName,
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
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(customerName))
        {
            throw new ArgumentException(
                "Customer name is required.");
        }

        var normalizedName = customerName.Trim().ToLower();

        var customer = await _context.Customers
            .AsNoTracking()
            .Where(x => x.BusinessId == businessId)
            .FirstOrDefaultAsync(
                x => x.Name.ToLower() == normalizedName,
                cancellationToken);

        if (customer is null)
        {
            return new
            {
                Found = false,
                Message = "No matching customer was found."
            };
        }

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
                x.Id,
                x.DebtTransactionId,
                x.Amount,
                x.PaidAtUtc,
                x.Reference,
                x.Notes
            })
            .ToListAsync(cancellationToken);

        var debtDetails = customerDebts
            .Select(x => new
            {
                x.DebtId,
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
                customer.Id,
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
