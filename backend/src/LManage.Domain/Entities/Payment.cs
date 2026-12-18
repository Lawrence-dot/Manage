using LManage.Domain.Common;

namespace LManage.Domain.Entities;

public sealed class Payment : Entity
{
    public Guid BusinessId { get; set; }
    public Guid DebtTransactionId { get; set; }
    public decimal Amount { get; set; }
    public DateTime PaidAtUtc { get; set; }
    public string? Reference { get; set; }
    public string? Notes { get; set; }
    public Guid? RepaymentInstallmentId { get; set; }
    public bool IsReversed { get; set; }
    public DateTime? ReversedAtUtc { get; set; }
    public string? ReversalReason { get; set; }

    public Business? Business { get; set; }
    public DebtTransaction? DebtTransaction { get; set; }
    public RepaymentInstallment? RepaymentInstallment { get; set; }
}
