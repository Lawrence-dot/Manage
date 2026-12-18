using LManage.Domain.Entities;
using Microsoft.AspNetCore.Identity;

namespace LManage.Infrastructure.Auth;

/// <summary>
/// An authenticated person who operates one LManage business account.
/// Business-level financial data is always scoped through BusinessId.
/// PhoneNumber, Email, EmailConfirmed and Identity security fields are inherited
/// from IdentityUser&lt;Guid&gt;.
/// </summary>
public sealed class ApplicationUser : IdentityUser<Guid>
{
    public Guid BusinessId { get; set; }
    public Business Business { get; set; } = null!;

    public string FullName { get; set; } = string.Empty;
    public string PreferredLanguage { get; set; } = "en";
    public string? ProfileImageUrl { get; set; }

    public bool IsActive { get; set; } = true;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAtUtc { get; set; }
    public DateTime? LastLoginAtUtc { get; set; }
}
