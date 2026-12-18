using LManage.Domain.Common;

namespace LManage.Domain.Entities;

/// <summary>Only a SHA-256 hash of the refresh token is persisted.</summary>
public sealed class RefreshToken : Entity
{
    public Guid UserId { get; set; }
    public string TokenHash { get; set; } = string.Empty;
    public DateTime ExpiresAtUtc { get; set; }
    public DateTime? RevokedAtUtc { get; set; }
}
