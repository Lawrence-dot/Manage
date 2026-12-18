using LManage.Domain.Common;

namespace LManage.Domain.Entities;

public sealed class CreditScoreHistory : Entity
{
    public Guid BusinessId { get; set; }
    public Guid CustomerId { get; set; }
    public int Score { get; set; }
    public string Grade { get; set; } = string.Empty;
    public decimal TimelinessFactor { get; set; }
    public decimal PaymentConsistencyFactor { get; set; }
    public decimal CreditUtilizationFactor { get; set; }
    public decimal RepaymentPlanCompletionFactor { get; set; }
    public int TransactionsEvaluated { get; set; }
    public string Explanation { get; set; } = string.Empty;
    public Customer? Customer { get; set; }
}
