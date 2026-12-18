using LManage.Domain.Common;

namespace LManage.Domain.Entities;

public sealed class AiConversation : Entity
{
    public Guid BusinessId { get; set; }
    public Guid UserId { get; set; }
    public string Title { get; set; } = "New conversation";
    public int? FeedbackRating { get; set; }
    public string? FeedbackComment { get; set; }
    public ICollection<AiMessage> Messages { get; set; } = new List<AiMessage>();
}
