using LManage.Domain.Common;

namespace LManage.Domain.Entities;

public sealed class CreditLimitHistory : Entity
{
    public Guid BusinessId { get; set; }
    public Guid CustomerId { get; set; }
    public decimal? PreviousLimit { get; set; }
    public decimal? NewLimit { get; set; }
    public string? Reason { get; set; }
    public Guid ChangedByUserId { get; set; }
    public Customer? Customer { get; set; }
}
