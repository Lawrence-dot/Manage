using LManage.Domain.Common;
using LManage.Domain.Enums;

namespace LManage.Domain.Entities;

public sealed class AiTransactionDraftItem : Entity
{
    public Guid BatchId { get; set; }
    public Guid BusinessId { get; set; }

    public DebtDirection Direction { get; set; }

    public Guid? CustomerId { get; set; }
    public Guid? SupplierId { get; set; }

    public string CounterpartyNameSnapshot { get; set; } = string.Empty;

    public decimal Amount { get; set; }

    public string Description { get; set; } = string.Empty;

    public DateTime TransactionDateUtc { get; set; }

    public DateTime? DueDateUtc { get; set; }

    // Populated only after successful confirmation.
    public Guid? DebtTransactionId { get; set; }

    public AiTransactionBatch? Batch { get; set; }
    public Customer? Customer { get; set; }
    public Supplier? Supplier { get; set; }
    public DebtTransaction? DebtTransaction { get; set; }
}