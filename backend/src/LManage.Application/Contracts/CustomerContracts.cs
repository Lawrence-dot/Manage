using System.ComponentModel.DataAnnotations;
using LManage.Domain.Enums;

namespace LManage.Application.Contracts;

public sealed class CreateCustomerRequest
{
    [Required, StringLength(120, MinimumLength = 1)] public string Name { get; init; } = string.Empty;
    [Required, StringLength(30, MinimumLength = 8)] public string PhoneNumber { get; init; } = string.Empty;
    [StringLength(500)] public string? Notes { get; init; }
    public ProfileType ProfileType { get; init; } = ProfileType.Permanent;
    [Range(typeof(decimal), "0", "9999999999999999")] public decimal? CreditLimit { get; init; }
}

public sealed class UpdateCustomerRequest
{
    [Required, StringLength(120, MinimumLength = 1)] public string Name { get; init; } = string.Empty;
    [Required, StringLength(30, MinimumLength = 8)] public string PhoneNumber { get; init; } = string.Empty;
    [StringLength(500)] public string? Notes { get; init; }
}

public sealed record CustomerResponse(
    Guid Id, string Name, string? PhoneNumber, string? Notes, ProfileType ProfileType,
    decimal? CreditLimit, decimal TotalCredit, decimal TotalPaid, decimal OutstandingBalance,
    DateTime CreatedAtUtc);
