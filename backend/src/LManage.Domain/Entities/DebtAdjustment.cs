using LManage.Domain.Common;
using LManage.Domain.Enums;

namespace LManage.Domain.Entities;

/// <summary>Append-only adjustment to a debt's principal. Amount is always positive.</summary>
public sealed class DebtAdjustment : Entity
{
    public Guid BusinessId { get; set; }
    public Guid DebtTransactionId { get; set; }
    public AdjustmentDirection Direction { get; set; }
    public decimal Amount { get; set; }
    public string Reason { get; set; } = string.Empty;
    public Guid CreatedByUserId { get; set; }
    public bool IsReversed { get; set; }
    public DateTime? ReversedAtUtc { get; set; }
    public string? ReversalReason { get; set; }
    public DebtTransaction? DebtTransaction { get; set; }
}
