using LManage.Domain.Common;

namespace LManage.Domain.Entities;

public sealed class NotificationPreference : Entity
{
    public Guid BusinessId { get; set; }
    public Guid UserId { get; set; }
    public bool InAppEnabled { get; set; } = true;
    public bool EmailEnabled { get; set; }
    public bool SmsEnabled { get; set; }
    public bool WhatsAppEnabled { get; set; }
    public bool CustomerDueRemindersEnabled { get; set; } = true;
    public bool SupplierDueRemindersEnabled { get; set; } = true;
    public bool CreditLimitAlertsEnabled { get; set; } = true;
    public bool DailySummaryEnabled { get; set; }
}
