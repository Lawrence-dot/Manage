using LManage.Domain.Common;
using LManage.Domain.Enums;

namespace LManage.Domain.Entities;

public sealed class RepaymentInstallment : Entity
{
    public Guid BusinessId { get; set; }
    public Guid RepaymentPlanId { get; set; }
    public int SequenceNumber { get; set; }
    public DateTime DueDateUtc { get; set; }
    public decimal Amount { get; set; }
    public decimal PaidAmount { get; set; }
    public InstallmentStatus Status { get; set; } = InstallmentStatus.Pending;
    public RepaymentPlan? RepaymentPlan { get; set; }
    public ICollection<Payment> Payments { get; set; } = new List<Payment>();
}
