using LManage.Domain.Common;

namespace LManage.Domain.Entities;

public sealed class AiMessage : Entity
{
    public Guid BusinessId { get; set; }
    public Guid ConversationId { get; set; }
    public string Role { get; set; } = string.Empty;
    public string Content { get; set; } = string.Empty;
    public string Provider { get; set; } = "RulesBasedAdvisor";
    public string? ContextJson { get; set; }
    public AiConversation? Conversation { get; set; }
}
