using LManage.Domain.Common;

namespace LManage.Domain.Entities;

public sealed class AuditLog : Entity
{
    public Guid BusinessId { get; set; }
    public Guid UserId { get; set; }
    public string EntityType { get; set; } = string.Empty;
    public Guid EntityId { get; set; }
    public string Action { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string? IpAddress { get; set; }
}
