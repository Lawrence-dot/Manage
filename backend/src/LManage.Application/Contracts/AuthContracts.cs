using System.ComponentModel.DataAnnotations;

namespace LManage.Application.Contracts;

public sealed class RegisterRequest
{
    [Required, StringLength(120, MinimumLength = 2)] public string BusinessName { get; init; } = string.Empty;
    [Required, StringLength(120, MinimumLength = 2)] public string FullName { get; init; } = string.Empty;
    [Required, EmailAddress, StringLength(256)] public string Email { get; init; } = string.Empty;
    [Required, MinLength(10), StringLength(100)] public string Password { get; init; } = string.Empty;
    [Phone, StringLength(30)] public string? PhoneNumber { get; init; }
    [StringLength(10)] public string PreferredLanguage { get; init; } = "en";
}

public sealed class LoginRequest
{
    [Required, EmailAddress] public string Email { get; init; } = string.Empty;
    [Required] public string Password { get; init; } = string.Empty;
}

public sealed record AuthUser(
    Guid Id, Guid BusinessId, string FullName, string Email, string BusinessName,
    string? PhoneNumber, string PreferredLanguage, string? ProfileImageUrl);
public sealed record AuthTokenResponse(string AccessToken, DateTime ExpiresAtUtc, AuthUser User);
public sealed record AuthTokenResult(AuthTokenResponse Response, string RefreshToken);
public sealed record AuthOperationResult(bool Succeeded, string? Error, AuthTokenResult? Tokens)
{
    public static AuthOperationResult Success(AuthTokenResult tokens) => new(true, null, tokens);
    public static AuthOperationResult Failure(string error) => new(false, error, null);
}
