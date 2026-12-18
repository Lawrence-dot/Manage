using System.ComponentModel.DataAnnotations;
using LManage.Domain.Enums;

namespace LManage.Application.Contracts;

public sealed class CreateSupplierRequest
{
    [Required, StringLength(120, MinimumLength = 1)] public string Name { get; init; } = string.Empty;
    [Phone, StringLength(30)] public string? PhoneNumber { get; init; }
    [StringLength(500)] public string? Notes { get; init; }
    public ProfileType ProfileType { get; init; } = ProfileType.Permanent;
}

public sealed class UpdateSupplierRequest
{
    [Required, StringLength(120, MinimumLength = 1)] public string Name { get; init; } = string.Empty;
    [Phone, StringLength(30)] public string? PhoneNumber { get; init; }
    [StringLength(500)] public string? Notes { get; init; }
}

public sealed record SupplierResponse(
    Guid Id, string Name, string? PhoneNumber, string? Notes, ProfileType ProfileType,
    decimal TotalCredit, decimal TotalPaid, decimal OutstandingBalance, DateTime CreatedAtUtc);
