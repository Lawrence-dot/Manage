using LManage.Domain.Common;

namespace LManage.Domain.Entities;

public sealed class AppNotification : Entity
{
    public Guid BusinessId { get; set; }
    public Guid UserId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
    public string Category { get; set; } = "General";
    public string? ActionUrl { get; set; }
    public DateTime? ReadAtUtc { get; set; }
}
