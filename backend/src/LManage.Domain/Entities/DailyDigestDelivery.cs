using LManage.Domain.Common;

namespace LManage.Domain.Entities;

public sealed class DailyDigestDelivery : Entity
{
    public Guid BusinessId { get; set; }
    public Guid UserId { get; set; }
    public DateOnly LocalDate { get; set; }
    public string DeliverySlot { get; set; } = string.Empty;
    public DateTime LastAttemptAtUtc { get; set; }
    public DateTime? SentAtUtc { get; set; }
    public string? LastError { get; set; }
}