using System.ComponentModel.DataAnnotations;

namespace LManage.Application.Contracts;

public sealed class HistoryQuery
{
    public DateTime? FromUtc { get; init; }
    public DateTime? ToUtc { get; init; }

    public string? Kind { get; init; }

    [StringLength(200)]
    public string? Search { get; init; }

    [Range(1, 1000000)]
    public int Page { get; init; } = 1;

    [Range(1, 100)]
    public int PageSize { get; init; } = 50;

    public string Sort { get; init; } = "date_desc";
}

public sealed record HistoryEventItem(
    Guid Id,
    string Kind,
    DateTime OccurredAtUtc,
    Guid? CounterpartyId,
    string CounterpartyName,
    decimal Amount,
    string Description,
    Guid ReferenceTransactionId,
    string Direction);

public sealed record HistorySummary(
    decimal TotalAmount,
    int Count,
    IReadOnlyDictionary<string, decimal> ByKind);

public sealed record HistoryResponse(
    IReadOnlyList<HistoryEventItem> Items,
    int TotalCount,
    int Page,
    int PageSize,
    HistorySummary Summary);