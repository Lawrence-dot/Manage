using System.ComponentModel.DataAnnotations;

namespace LManage.Application.Contracts;

public sealed class UpdateBusinessRequest
{
    [Required, StringLength(120, MinimumLength = 2)]
    public string Name { get; init; } = string.Empty;

    [Required, RegularExpression("^[A-Za-z]{3}$", ErrorMessage = "CurrencyCode must be a three-letter currency code.")]
    public string CurrencyCode { get; init; } = "NGN";

    [Phone, StringLength(30)]
    public string? PhoneNumber { get; init; }

    [StringLength(250)]
    public string? Address { get; init; }
}

public sealed record BusinessProfileResponse(
    Guid Id,
    string Name,
    string CurrencyCode,
    string? PhoneNumber,
    string? Address,
    DateTime CreatedAtUtc,
    DateTime? UpdatedAtUtc);
