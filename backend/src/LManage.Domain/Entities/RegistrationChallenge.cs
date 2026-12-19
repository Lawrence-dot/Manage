using LManage.Domain.Common;

namespace LManage.Domain.Entities;

/// <summary>
/// Stores temporary registration verification state.
/// Plaintext verification and registration codes are never persisted.
/// </summary>
public sealed class RegistrationChallenge : Entity
{
    public string Email { get; set; } = string.Empty;

    public string NormalizedEmail { get; set; } = string.Empty;

    // First code: verifies email ownership.
    public string? VerificationCodeHash { get; set; }

    public DateTime? VerificationCodeExpiresAtUtc { get; set; }

    public int VerificationAttempts { get; set; }

    public DateTime? EmailVerifiedAtUtc { get; set; }

    // Second code: authorizes account registration.
    public string? RegistrationCodeHash { get; set; }

    public DateTime? RegistrationCodeExpiresAtUtc { get; set; }

    public int RegistrationAttempts { get; set; }

    // A challenge can only create one account.
    public DateTime? ConsumedAtUtc { get; set; }

    public DateTime? LastCodeSentAtUtc { get; set; }

    public DateTime? VerificationCodeSentAtUtc { get; set; }

    public DateTime? RegistrationCodeSentAtUtc { get; set; }
}