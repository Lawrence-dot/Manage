using LManage.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using LManage.Domain.Entities;

namespace LManage.Application.Abstractions;

public interface IAppDbContext
{
    DbSet<Business> Businesses { get; }
    DbSet<Customer> Customers { get; }
    DbSet<Supplier> Suppliers { get; }
    DbSet<DebtTransaction> DebtTransactions { get; }
    DbSet<Payment> Payments { get; }
    DbSet<RefreshToken> RefreshTokens { get; }
    DbSet<DebtAdjustment> DebtAdjustments { get; }
    DbSet<CreditLimitHistory> CreditLimitHistories { get; }
    DbSet<CreditScoreHistory> CreditScoreHistories { get; }
    DbSet<RepaymentPlan> RepaymentPlans { get; }
    DbSet<RepaymentInstallment> RepaymentInstallments { get; }
    DbSet<AppNotification> Notifications { get; }
    DbSet<NotificationPreference> NotificationPreferences { get; }
    DbSet<Reminder> Reminders { get; }
    DbSet<AuditLog> AuditLogs { get; }
    DbSet<AiConversation> AiConversations { get; }
    DbSet<AiMessage> AiMessages { get; }
        DbSet<AiTransactionBatch> AiTransactionBatches { get; }

    DbSet<AiTransactionDraftItem> AiTransactionDraftItems { get; }

    DatabaseFacade Database { get; }
    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);
}
