using LManage.Domain.Common;
using LManage.Domain.Enums;

namespace LManage.Domain.Entities;

/// <summary>
/// Records the original credit event. Its amount is not edited when payments arrive;
/// outstanding balance is derived from the payment ledger.
/// </summary>
public sealed class DebtTransaction : Entity
{
    public Guid BusinessId { get; set; }
    public DebtDirection Direction { get; set; }
    public Guid? CustomerId { get; set; }
    public Guid? SupplierId { get; set; }
    public string CounterpartyNameSnapshot { get; set; } = string.Empty;
    public decimal Amount { get; set; }
    public string Description { get; set; } = string.Empty;
    public DateTime TransactionDateUtc { get; set; }
    public DateTime? DueDateUtc { get; set; }
    public bool IsReversed { get; set; }
    public DateTime? ReversedAtUtc { get; set; }
    public string? ReversalReason { get; set; }
    public Guid? ReversedByUserId { get; set; }

    public Business? Business { get; set; }
    public Customer? Customer { get; set; }
    public Supplier? Supplier { get; set; }
    public ICollection<Payment> Payments { get; set; } = new List<Payment>();
    public ICollection<DebtAdjustment> Adjustments { get; set; } = new List<DebtAdjustment>();
}
