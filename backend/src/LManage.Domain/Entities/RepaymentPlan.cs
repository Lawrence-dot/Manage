using LManage.Domain.Common;
using LManage.Domain.Enums;

namespace LManage.Domain.Entities;

public sealed class RepaymentPlan : Entity
{
    public Guid BusinessId { get; set; }
    public Guid DebtTransactionId { get; set; }
    public Guid CreatedByUserId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? Notes { get; set; }
    public decimal PlannedAmount { get; set; }
    public RepaymentFrequency Frequency { get; set; }
    public RepaymentPlanStatus Status { get; set; } = RepaymentPlanStatus.Active;
    public DateTime FirstDueDateUtc { get; set; }
    public DateTime? CompletedAtUtc { get; set; }
    public DebtTransaction? DebtTransaction { get; set; }
    public ICollection<RepaymentInstallment> Installments { get; set; } = new List<RepaymentInstallment>();
}
