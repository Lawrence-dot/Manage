using System.ComponentModel.DataAnnotations;
using LManage.Domain.Enums;

namespace LManage.Application.Contracts;

public sealed class TransactionHistoryQuery
{
    [Range(1, 1000000)]
    public int Page { get; init; } = 1;

    [Range(1, 100)]
    public int PageSize { get; init; } = 20;

    public DateTime? FromUtc { get; init; }
    public DateTime? ToUtc { get; init; }
}

public sealed record TransactionHistoryPayment(
    Guid Id,
    decimal Amount,
    DateTime PaidAtUtc,
    string? Reference,
    string? Notes,
    bool IsReversed = false,
    string? ReversalReason = null);

public sealed record TransactionHistoryItem(
    Guid Id,
    string Description,
    string CounterpartyName,
    decimal Amount,
    decimal AmountPaid,
    decimal OutstandingBalance,
    DateTime TransactionDateUtc,
    DateTime? DueDateUtc,
    bool IsOverdue,
    IReadOnlyList<TransactionHistoryPayment> Payments,
    bool IsReversed = false);

public sealed record CounterpartyTransactionHistoryResponse(
    Guid CounterpartyId,
    string CounterpartyName,
    ProfileType ProfileType,
    DateTime? FromUtc,
    DateTime? ToUtc,
    decimal TotalTransactionAmount,
    decimal TotalPaid,
    decimal OutstandingBalance,
    int TotalCount,
    int Page,
    int PageSize,
    int TotalPages,
    IReadOnlyList<TransactionHistoryItem> Transactions);
