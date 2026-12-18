using System.ComponentModel.DataAnnotations;

namespace LManage.Application.Contracts;

public sealed class UpdateUserProfileRequest
{
    [Required, StringLength(120, MinimumLength = 2)]
    public string FullName { get; init; } = string.Empty;

    [Phone, StringLength(30)]
    public string? PhoneNumber { get; init; }

    [Required, StringLength(10, MinimumLength = 2)]
    public string PreferredLanguage { get; init; } = "en";

    [StringLength(500)]
    public string? ProfileImageUrl { get; init; }
}

public sealed class ChangePasswordRequest
{
    [Required]
    public string CurrentPassword { get; init; } = string.Empty;

    [Required, MinLength(10), StringLength(100)]
    public string NewPassword { get; init; } = string.Empty;

    [Required, Compare(nameof(NewPassword))]
    public string ConfirmNewPassword { get; init; } = string.Empty;
}

public sealed record UserProfileResponse(
    Guid Id,
    Guid BusinessId,
    string FullName,
    string Email,
    string? PhoneNumber,
    string PreferredLanguage,
    string? ProfileImageUrl,
    string BusinessName,
    DateTime CreatedAtUtc,
    DateTime? LastLoginAtUtc);

public sealed record ChangePasswordResponse(string Message);
