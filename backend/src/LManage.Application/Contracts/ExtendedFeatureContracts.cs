using System.ComponentModel.DataAnnotations;
using LManage.Domain.Enums;

namespace LManage.Application.Contracts;

public sealed class CreditLimitUpdateRequest
{
    [Range(typeof(decimal), "0", "9999999999999999")]
    public required decimal? NewCreditLimit { get; init; }
    [StringLength(500)] public string? Reason { get; init; }
}

public sealed record CreditLimitHistoryItem(
    Guid Id, decimal? PreviousLimit, decimal? NewLimit, string? Reason, Guid ChangedByUserId, DateTime ChangedAtUtc);

public sealed record CustomerCreditScoreResponse(
    Guid CustomerId, string CustomerName, bool IsAvailable, int? Score, string Grade,
    decimal? TimelinessFactor, decimal? PaymentConsistencyFactor, decimal? CreditUtilizationFactor,
    decimal? RepaymentPlanCompletionFactor, int TransactionsEvaluated, decimal OutstandingBalance,
    decimal? CreditLimit, string Explanation, DateTime? CalculatedAtUtc);

public sealed record CreditOverviewResponse(
    decimal TotalCreditExtended, decimal TotalOutstanding, decimal TotalAvailableCredit,
    int CustomersWithCreditLimit, int CustomersNearLimit, int CustomersOverLimit,
    IReadOnlyList<CustomerCreditOverviewItem> Customers);
public sealed record CustomerCreditOverviewItem(
    Guid CustomerId, string CustomerName, decimal? CreditLimit, decimal OutstandingBalance,
    decimal? AvailableCredit, decimal? UtilizationPercent, int? CreditScore, string ScoreGrade);

public sealed record DashboardActivityItem(
    Guid Id, string Type, string Title, string Description, decimal Amount,
    DateTime OccurredAtUtc, string? Status, Guid? RelatedEntityId);
public sealed record DashboardCashFlowMonth(
    int Year, int Month, string Label, decimal CustomerCollections, decimal SupplierPayments,
    decimal NewReceivables, decimal NewPayables);
public sealed record DashboardAttentionItem(
    Guid DebtTransactionId, string Direction, string CounterpartyName, string Description,
    decimal OutstandingBalance, DateTime? DueDateUtc, string Status);

public sealed class CreateRepaymentPlanRequest
{
    [Required] public Guid DebtTransactionId { get; init; }
    [Required, StringLength(120, MinimumLength = 2)] public string Title { get; init; } = string.Empty;
    [Range(2, 60)] public int NumberOfInstallments { get; init; }
    public RepaymentFrequency Frequency { get; init; } = RepaymentFrequency.Weekly;
    public DateTime FirstDueDateUtc { get; init; }
    [StringLength(500)] public string? Notes { get; init; }
}

public sealed class UpdateRepaymentPlanRequest
{
    [Required, StringLength(120, MinimumLength = 2)] public string Title { get; init; } = string.Empty;
    [StringLength(500)] public string? Notes { get; init; }
}

public sealed class RecordInstallmentPaymentRequest
{
    [Range(typeof(decimal), "0.01", "9999999999999999")] public decimal Amount { get; init; }
    public DateTime? PaidAtUtc { get; init; }
    [StringLength(100)] public string? Reference { get; init; }
    [StringLength(500)] public string? Notes { get; init; }
}

public sealed record RepaymentInstallmentResponse(
    Guid Id, int SequenceNumber, DateTime DueDateUtc, decimal Amount, decimal PaidAmount,
    decimal OutstandingAmount, InstallmentStatus Status);
public sealed record RepaymentPlanResponse(
    Guid Id, Guid DebtTransactionId, string Title, decimal PlannedAmount, decimal PaidAmount,
    decimal OutstandingAmount, RepaymentFrequency Frequency, RepaymentPlanStatus Status,
    DateTime FirstDueDateUtc, DateTime CreatedAtUtc, IReadOnlyList<RepaymentInstallmentResponse> Installments);

public sealed record NotificationResponse(
    Guid Id, string Title, string Message, string Category, string? ActionUrl,
    DateTime CreatedAtUtc, DateTime? ReadAtUtc, bool IsRead);

public sealed class UpdateNotificationPreferencesRequest
{
    public bool InAppEnabled { get; init; } = true;
    public bool EmailEnabled { get; init; }
    public bool SmsEnabled { get; init; }
    public bool WhatsAppEnabled { get; init; }
    public bool CustomerDueRemindersEnabled { get; init; } = true;
    public bool SupplierDueRemindersEnabled { get; init; } = true;
    public bool CreditLimitAlertsEnabled { get; init; } = true;
    public bool DailySummaryEnabled { get; init; }
}

public sealed record NotificationPreferencesResponse(
    bool InAppEnabled, bool EmailEnabled, bool SmsEnabled, bool WhatsAppEnabled,
    bool CustomerDueRemindersEnabled, bool SupplierDueRemindersEnabled,
    bool CreditLimitAlertsEnabled, bool DailySummaryEnabled);

public sealed class CreateReminderRequest
{
    public Guid? DebtTransactionId { get; init; }
    [Required, StringLength(120, MinimumLength = 1)] public string RecipientName { get; init; } = string.Empty;
    [StringLength(256)] public string? RecipientAddress { get; init; }
    [Required, StringLength(1000, MinimumLength = 1)] public string Message { get; init; } = string.Empty;
    public ReminderChannel Channel { get; init; } = ReminderChannel.InApp;
    public DateTime ScheduledAtUtc { get; init; }
}

public sealed record ReminderResponse(
    Guid Id, Guid? DebtTransactionId, string RecipientName, string? RecipientAddress,
    string Message, ReminderChannel Channel, ReminderStatus Status,
    DateTime ScheduledAtUtc, DateTime? ProcessedAtUtc, string? LastError);

public sealed class ReportDateQuery
{
    public DateTime? FromUtc { get; init; }
    public DateTime? ToUtc { get; init; }
}

public sealed record DebtReportRow(
    Guid DebtTransactionId, string CounterpartyName, string Description, decimal AdjustedPrincipal,
    decimal AmountPaid, decimal OutstandingBalance, DateTime TransactionDateUtc,
    DateTime? DueDateUtc, string Status);
public sealed record PaymentReportRow(
    Guid PaymentId, Guid DebtTransactionId, string CounterpartyName, string Direction,
    decimal Amount, DateTime PaidAtUtc, string? Reference);
public sealed record CustomerPerformanceReportRow(
    Guid CustomerId, string CustomerName, int TransactionCount, decimal TotalCredit,
    decimal TotalPaid, decimal OutstandingBalance, int? CreditScore, string ScoreGrade);
public sealed record CashFlowReportRow(
    int Year, int Month, decimal CustomerCollections, decimal SupplierPayments,
    decimal NewReceivables, decimal NewPayables);

public sealed class AskAdvisorRequest
{
    public Guid? ConversationId { get; init; }
    [Required, StringLength(2000, MinimumLength = 2)] public string Message { get; init; } = string.Empty;
}
public sealed class AdvisorFeedbackRequest
{
    [Range(1, 5)] public int Rating { get; init; }
    [StringLength(1000)] public string? Comment { get; init; }
}
public sealed record AdvisorMessageResponse(
    Guid Id,
    string Role,
    string Content,
    string Provider,
    DateTime CreatedAtUtc,
    string? ContextJson);
public sealed record AdvisorConversationSummary(Guid Id, string Title, DateTime CreatedAtUtc, DateTime? UpdatedAtUtc, int MessageCount);
public sealed record AdvisorConversationResponse(Guid Id, string Title, DateTime CreatedAtUtc, IReadOnlyList<AdvisorMessageResponse> Messages);
public sealed record AdvisorAnswerResponse(Guid ConversationId, AdvisorMessageResponse UserMessage,
    AdvisorMessageResponse AssistantMessage, decimal TotalReceivables, decimal TotalPayables,
    decimal OverdueReceivables, decimal UpcomingPayables, string Provider);

public sealed class DebtAdjustmentRequest
{
    public AdjustmentDirection Direction { get; init; }
    [Range(typeof(decimal), "0.01", "9999999999999999")] public decimal Amount { get; init; }
    [Required, StringLength(500, MinimumLength = 3)] public string Reason { get; init; } = string.Empty;
}
public sealed record DebtAdjustmentResponse(
    Guid Id, Guid DebtTransactionId, AdjustmentDirection Direction, decimal Amount,
    string Reason, DateTime CreatedAtUtc, bool IsReversed);

public sealed class ReverseFinancialRecordRequest
{
    [Required, StringLength(500, MinimumLength = 3)] public string Reason { get; init; } = string.Empty;
}

public sealed class PagedQuery
{
    [Range(1, 1000000)] public int Page { get; init; } = 1;
    [Range(1, 100)] public int PageSize { get; init; } = 20;
    public DateTime? FromUtc { get; init; }
    public DateTime? ToUtc { get; init; }
}

public sealed record PagedResult<T>(int Page, int PageSize, int TotalCount, int TotalPages, IReadOnlyList<T> Items);
public sealed record ReminderQueueResponse(Guid ReminderId, ReminderStatus Status, string Message);

public sealed record PaymentListItem(
    Guid Id, Guid DebtTransactionId, string CounterpartyName, string Direction,
    decimal Amount, DateTime PaidAtUtc, string? Reference, string? Notes,
    bool IsReversed = false, string? ReversalReason = null);

public sealed record AuditLogResponse(Guid Id, Guid UserId, string EntityType, Guid EntityId,
    string Action, string Description, string? IpAddress, DateTime CreatedAtUtc);
