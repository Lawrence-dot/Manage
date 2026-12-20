
using LManage.Domain.Common;

namespace LManage.Domain.Entities;

/// <summary>
/// Stores temporary registration verification state.
/// Plaintext verification codes and registration tokens are never persisted.
/// </summary>
public sealed class RegistrationChallenge : Entity
{
    public string Email { get; set; } = string.Empty;

    public string NormalizedEmail { get; set; } = string.Empty;

    // Email verification code.
    public string? VerificationCodeHash { get; set; }

    public DateTime? VerificationCodeExpiresAtUtc { get; set; }

    public int VerificationAttempts { get; set; }

    public DateTime? EmailVerifiedAtUtc { get; set; }

    // Short-lived, single-use registration token.
    public string? RegistrationTokenHash { get; set; }

    public DateTime? RegistrationTokenExpiresAtUtc { get; set; }

    // A challenge can only create one account.
    public DateTime? ConsumedAtUtc { get; set; }

    public DateTime? VerificationCodeSentAtUtc { get; set; }
}
