using System.ComponentModel.DataAnnotations;
using LManage.Domain.Enums;

namespace LManage.Application.Contracts;

public sealed class DebtTransactionListQuery
{
    public DateTime? FromUtc { get; init; }
    public DateTime? ToUtc { get; init; }

    public string? DateField { get; init; }

    public string Status { get; init; } = "all";

    public int Page { get; init; } = 1;

    public int PageSize { get; init; } = 50;

    public string Sort { get; init; } = "dueDate";

    public string SortDirection { get; init; } = "asc";
}

public sealed record DebtTransactionListItem(
    Guid Id,
    Guid? CustomerId,
    Guid? SupplierId,
    string CounterpartyName,
    string Description,
    decimal Amount,
    decimal PaidAmount,
    decimal RemainingAmount,
    DateTime TransactionDateUtc,
    DateTime? DueDateUtc,
    DateTime CreatedAtUtc,
    string Status,
    int? DaysOverdue,
    DateTime? LastPaymentAtUtc);

public sealed record DebtTransactionListSummary(
    decimal TotalAmount,
    decimal TotalPaidAmount,
    decimal TotalRemainingAmount,
    int OpenCount,
    int OverdueCount,
    decimal OverdueAmount,
    decimal CreatedInPeriodAmount,
    decimal PaidInPeriodAmount);

public sealed record DebtTransactionListResponse(
    IReadOnlyList<DebtTransactionListItem> Items,
    int TotalCount,
    int Page,
    int PageSize,
    DebtTransactionListSummary Summary);

/// <summary>When CounterpartyId is omitted, a linked profile is created in the same request.
/// SaveAsPermanent=false creates a one-time profile; true creates a permanent profile.</summary>
public sealed class CreateDebtTransactionRequest
{
    public Guid? CounterpartyId { get; init; }
    [StringLength(120)] public string? CounterpartyName { get; init; }
    [Phone, StringLength(30)] public string? CounterpartyPhone { get; init; }
    public bool SaveAsPermanent { get; init; }
    [Range(typeof(decimal), "0.01", "9999999999999999")] public decimal Amount { get; init; }
    [Required, StringLength(250)] public string Description { get; init; } = string.Empty;
    public DateTime? TransactionDateUtc { get; init; }
    public DateTime? DueDateUtc { get; init; }
}

public sealed class RecordPaymentRequest
{
    [Range(typeof(decimal), "0.01", "9999999999999999")] public decimal Amount { get; init; }
    public DateTime? PaidAtUtc { get; init; }
    [StringLength(100)] public string? Reference { get; init; }
    [StringLength(500)] public string? Notes { get; init; }
}

public sealed record DebtTransactionResponse(
    Guid Id, DebtDirection Direction, Guid? CustomerId, Guid? SupplierId,
    string CounterpartyName, ProfileType ProfileType, decimal Amount, decimal AmountPaid,
    decimal OutstandingBalance, string Description, DateTime TransactionDateUtc,
    DateTime? DueDateUtc, bool IsOverdue, bool IsReversed = false);

public sealed record PaymentResponse(
    Guid Id, Guid DebtTransactionId, decimal Amount, DateTime PaidAtUtc,
    string? Reference, string? Notes);

public sealed record DebtAdjustmentDetailResponse(
    Guid Id, AdjustmentDirection Direction, decimal Amount, string Reason, DateTime CreatedAtUtc,
    bool IsReversed, DateTime? ReversedAtUtc, string? ReversalReason);

public sealed record DebtTransactionDetailResponse(
    Guid Id, DebtDirection Direction, Guid? CustomerId, Guid? SupplierId, string CounterpartyName,
    ProfileType ProfileType, decimal OriginalAmount, decimal AdjustedPrincipal, decimal AmountPaid,
    decimal OutstandingBalance, string Description, DateTime TransactionDateUtc, DateTime? DueDateUtc,
    string Status, bool IsReversed, DateTime? ReversedAtUtc, string? ReversalReason,
    DateTime CreatedAtUtc, DateTime? UpdatedAtUtc, IReadOnlyList<TransactionHistoryPayment> Payments,
    IReadOnlyList<DebtAdjustmentDetailResponse> Adjustments);

public sealed record DashboardSummaryResponse(
    decimal TotalReceivables, decimal TotalPayables, decimal NetOutstandingPosition,
    decimal OverdueReceivables, decimal UpcomingPayables, int OpenReceivableCount,
    int OpenPayableCount);
