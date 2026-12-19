using LManage.Domain.Common;
using LManage.Domain.Enums;

namespace LManage.Domain.Entities;

public sealed class AiTransactionBatch : Entity
{
    public Guid BusinessId { get; set; }
    public Guid UserId { get; set; }
    public Guid ConversationId { get; set; }

    public AiTransactionBatchStatus Status { get; set; }
        = AiTransactionBatchStatus.PendingConfirmation;

    public DateTime ExpiresAtUtc { get; set; }

    public DateTime? ConfirmedAtUtc { get; set; }
    public Guid? ConfirmedByUserId { get; set; }

    public DateTime? CancelledAtUtc { get; set; }

    // SQL Server concurrency token.
    public byte[] RowVersion { get; set; } = [];

    public Business? Business { get; set; }
    public AiConversation? Conversation { get; set; }

    public ICollection<AiTransactionDraftItem> Items { get; set; }
        = new List<AiTransactionDraftItem>();
}