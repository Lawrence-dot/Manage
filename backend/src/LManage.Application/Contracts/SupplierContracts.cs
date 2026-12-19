
using System.ComponentModel.DataAnnotations;
using LManage.Domain.Enums;

namespace LManage.Application.Contracts;

public sealed class CreateSupplierRequest
{
    [Required, StringLength(120, MinimumLength = 1)]
    public string Name { get; init; } = string.Empty;

    [Phone, StringLength(30)]
    public string? PhoneNumber { get; init; }

    [StringLength(500)]
    public string? Notes { get; init; }

    public ProfileType ProfileType { get; init; } = ProfileType.Permanent;
}

public sealed class UpdateSupplierRequest
{
    [Required, StringLength(120, MinimumLength = 1)]
    public string Name { get; init; } = string.Empty;

    [Phone, StringLength(30)]
    public string? PhoneNumber { get; init; }

    [StringLength(500)]
    public string? Notes { get; init; }
}

public sealed class SupplierListQuery
{
    public string? Search { get; init; }
    public DateTime? FromUtc { get; init; }
    public DateTime? ToUtc { get; init; }
    public string? ProfileType { get; init; }
    public bool? OnlyWithActivityInPeriod { get; init; }
    public int Page { get; init; } = 1;
    public int PageSize { get; init; } = 50;
    public string Sort { get; init; } = "name";
}

public sealed record SupplierListItem(
    Guid Id,
    string Name,
    string? PhoneNumber,
    ProfileType ProfileType,
    DateTime CreatedAtUtc,
    decimal CurrentOutstanding,
    decimal CreditReceivedInPeriod,
    decimal PaidInPeriod,
    int ActivityCountInPeriod,
    DateTime? LastActivityAtUtc);
    
public sealed record SupplierListSummary(
    decimal TotalCurrentOutstanding,
    decimal TotalCreditReceivedInPeriod,
    decimal TotalPaidInPeriod,
    int ActiveSupplierCount);

public sealed record SupplierListResponse(
    IReadOnlyList<SupplierListItem> Items,
    int TotalCount,
    int Page,
    int PageSize,
    SupplierListSummary Summary);

public sealed record SupplierResponse(
    Guid Id,
    string Name,
    string? PhoneNumber,
    string? Notes,
    ProfileType ProfileType,
    decimal TotalCredit,
    decimal TotalPaid,
    decimal OutstandingBalance,
    DateTime CreatedAtUtc);

public sealed record SupplierDetailResponse(
    Guid Id,
    string Name,
    string? PhoneNumber,
    string? Notes,
    ProfileType ProfileType,
    decimal CurrentOutstanding,
    decimal TotalCreditReceived,
    decimal TotalPaid,
    DateTime CreatedAtUtc);
