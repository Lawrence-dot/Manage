using LManage.Domain.Common;
using LManage.Domain.Enums;

namespace LManage.Domain.Entities;

public sealed class Reminder : Entity
{
    public Guid BusinessId { get; set; }
    public Guid CreatedByUserId { get; set; }
    public Guid? DebtTransactionId { get; set; }
    public string RecipientName { get; set; } = string.Empty;
    public string? RecipientAddress { get; set; }
    public string Message { get; set; } = string.Empty;
    public ReminderChannel Channel { get; set; }
    public ReminderStatus Status { get; set; } = ReminderStatus.Pending;
    public DateTime ScheduledAtUtc { get; set; }
    public DateTime? ProcessedAtUtc { get; set; }
    public string? LastError { get; set; }
    public DebtTransaction? DebtTransaction { get; set; }
}
