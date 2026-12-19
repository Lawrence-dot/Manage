using LManage.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LManage.Infrastructure.Persistence;

internal sealed class BusinessConfiguration : IEntityTypeConfiguration<Business>
{
    public void Configure(EntityTypeBuilder<Business> builder)
    {
        builder.ToTable("Businesses");
        builder.Property(x => x.Name).HasMaxLength(120).IsRequired();
        builder.Property(x => x.CurrencyCode).HasMaxLength(3).IsRequired();
        builder.Property(x => x.PhoneNumber).HasMaxLength(30);
        builder.Property(x => x.Address).HasMaxLength(250);
    }
}

internal sealed class CustomerConfiguration : IEntityTypeConfiguration<Customer>
{
    public void Configure(EntityTypeBuilder<Customer> builder)
    {
        builder.ToTable("Customers");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Name).HasMaxLength(120).IsRequired();
        builder.Property(x => x.PhoneNumber).HasMaxLength(30);
        builder.Property(x => x.Notes).HasMaxLength(500);
        builder.Property(x => x.ProfileType).HasConversion<string>().HasMaxLength(20);
        builder.Property(x => x.CreditLimit).HasPrecision(18, 2);
        builder.HasIndex(x => new { x.BusinessId, x.Name });
        builder.HasIndex(x => new { x.BusinessId, x.PhoneNumber })
            .IsUnique()
            .HasFilter("[PhoneNumber] IS NOT NULL");
        builder.HasOne(x => x.Business).WithMany().HasForeignKey(x => x.BusinessId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class SupplierConfiguration : IEntityTypeConfiguration<Supplier>
{
    public void Configure(EntityTypeBuilder<Supplier> builder)
    {
        builder.ToTable("Suppliers");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Name).HasMaxLength(120).IsRequired();
        builder.Property(x => x.PhoneNumber).HasMaxLength(30);
        builder.Property(x => x.Notes).HasMaxLength(500);
        builder.Property(x => x.ProfileType).HasConversion<string>().HasMaxLength(20);
        builder.HasIndex(x => new { x.BusinessId, x.Name });
        builder.HasOne(x => x.Business).WithMany().HasForeignKey(x => x.BusinessId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class DebtTransactionConfiguration : IEntityTypeConfiguration<DebtTransaction>
{
    public void Configure(EntityTypeBuilder<DebtTransaction> builder)
    {
        builder.ToTable("DebtTransactions", table =>
        {
            table.HasCheckConstraint("CK_DebtTransactions_Amount_Positive", "[Amount] > 0");
            table.HasCheckConstraint("CK_DebtTransactions_Counterparty", "([Direction] = 'Receivable' AND [CustomerId] IS NOT NULL AND [SupplierId] IS NULL) OR ([Direction] = 'Payable' AND [SupplierId] IS NOT NULL AND [CustomerId] IS NULL)");
        });
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Direction).HasConversion<string>().HasMaxLength(20);
        builder.Property(x => x.CounterpartyNameSnapshot).HasMaxLength(120).IsRequired();
        builder.Property(x => x.Amount).HasPrecision(18, 2);
        builder.Property(x => x.Description).HasMaxLength(250).IsRequired();
        builder.Property(x => x.ReversalReason).HasMaxLength(500);
        builder.HasIndex(x => new { x.BusinessId, x.Direction, x.DueDateUtc });
        builder.HasOne(x => x.Business).WithMany().HasForeignKey(x => x.BusinessId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(x => x.Customer).WithMany(x => x.DebtTransactions).HasForeignKey(x => x.CustomerId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(x => x.Supplier).WithMany(x => x.DebtTransactions).HasForeignKey(x => x.SupplierId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class PaymentConfiguration : IEntityTypeConfiguration<Payment>
{
    public void Configure(EntityTypeBuilder<Payment> builder)
    {
        builder.ToTable("Payments", table => table.HasCheckConstraint("CK_Payments_Amount_Positive", "[Amount] > 0"));
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Amount).HasPrecision(18, 2);
        builder.Property(x => x.Reference).HasMaxLength(100);
        builder.Property(x => x.Notes).HasMaxLength(500);
        builder.Property(x => x.ReversalReason).HasMaxLength(500);
        builder.HasIndex(x => new { x.BusinessId, x.DebtTransactionId });
        builder.HasOne(x => x.RepaymentInstallment).WithMany(x => x.Payments)
            .HasForeignKey(x => x.RepaymentInstallmentId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(x => x.Business).WithMany().HasForeignKey(x => x.BusinessId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(x => x.DebtTransaction).WithMany(x => x.Payments).HasForeignKey(x => x.DebtTransactionId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class RefreshTokenConfiguration : IEntityTypeConfiguration<RefreshToken>
{
    public void Configure(EntityTypeBuilder<RefreshToken> builder)
    {
        builder.ToTable("RefreshTokens");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.TokenHash).HasMaxLength(64).IsRequired();
        builder.HasIndex(x => x.TokenHash).IsUnique();
        builder.HasIndex(x => new { x.UserId, x.ExpiresAtUtc });
    }
}

internal sealed class DebtAdjustmentConfiguration : IEntityTypeConfiguration<DebtAdjustment>
{
    public void Configure(EntityTypeBuilder<DebtAdjustment> builder)
    {
        builder.ToTable("DebtAdjustments", table => table.HasCheckConstraint("CK_DebtAdjustments_Amount_Positive", "[Amount] > 0"));
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Direction).HasConversion<string>().HasMaxLength(30);
        builder.Property(x => x.Amount).HasPrecision(18, 2);
        builder.Property(x => x.Reason).HasMaxLength(500).IsRequired();
        builder.Property(x => x.ReversalReason).HasMaxLength(500);
        builder.HasIndex(x => new { x.BusinessId, x.DebtTransactionId });
        builder.HasOne(x => x.DebtTransaction).WithMany(x => x.Adjustments).HasForeignKey(x => x.DebtTransactionId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class CreditLimitHistoryConfiguration : IEntityTypeConfiguration<CreditLimitHistory>
{
    public void Configure(EntityTypeBuilder<CreditLimitHistory> builder)
    {
        builder.ToTable("CreditLimitHistories");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.PreviousLimit).HasPrecision(18, 2);
        builder.Property(x => x.NewLimit).HasPrecision(18, 2);
        builder.Property(x => x.Reason).HasMaxLength(500);
        builder.HasIndex(x => new { x.BusinessId, x.CustomerId, x.CreatedAtUtc });
        builder.HasOne(x => x.Customer).WithMany().HasForeignKey(x => x.CustomerId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class CreditScoreHistoryConfiguration : IEntityTypeConfiguration<CreditScoreHistory>
{
    public void Configure(EntityTypeBuilder<CreditScoreHistory> builder)
    {
        builder.ToTable("CreditScoreHistories", table => table.HasCheckConstraint("CK_CreditScoreHistories_Score", "[Score] >= 0 AND [Score] <= 100"));
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Grade).HasMaxLength(30).IsRequired();
        builder.Property(x => x.TimelinessFactor).HasPrecision(5, 2);
        builder.Property(x => x.PaymentConsistencyFactor).HasPrecision(5, 2);
        builder.Property(x => x.CreditUtilizationFactor).HasPrecision(5, 2);
        builder.Property(x => x.RepaymentPlanCompletionFactor).HasPrecision(5, 2);
        builder.Property(x => x.Explanation).HasMaxLength(1000).IsRequired();
        builder.HasIndex(x => new { x.BusinessId, x.CustomerId, x.CreatedAtUtc });
        builder.HasOne(x => x.Customer).WithMany().HasForeignKey(x => x.CustomerId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class RepaymentPlanConfiguration : IEntityTypeConfiguration<RepaymentPlan>
{
    public void Configure(EntityTypeBuilder<RepaymentPlan> builder)
    {
        builder.ToTable("RepaymentPlans", table => table.HasCheckConstraint("CK_RepaymentPlans_PlannedAmount", "[PlannedAmount] > 0"));
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Title).HasMaxLength(120).IsRequired();
        builder.Property(x => x.Notes).HasMaxLength(500);
        builder.Property(x => x.PlannedAmount).HasPrecision(18, 2);
        builder.Property(x => x.Frequency).HasConversion<string>().HasMaxLength(20);
        builder.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
        builder.HasIndex(x => new { x.BusinessId, x.Status, x.FirstDueDateUtc });
        builder.HasIndex(x => new { x.BusinessId, x.DebtTransactionId })
            .IsUnique().HasFilter("[Status] = 'Active'");
        builder.HasOne(x => x.DebtTransaction).WithMany().HasForeignKey(x => x.DebtTransactionId).OnDelete(DeleteBehavior.Restrict);
        builder.HasMany(x => x.Installments).WithOne(x => x.RepaymentPlan).HasForeignKey(x => x.RepaymentPlanId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class RepaymentInstallmentConfiguration : IEntityTypeConfiguration<RepaymentInstallment>
{
    public void Configure(EntityTypeBuilder<RepaymentInstallment> builder)
    {
        builder.ToTable("RepaymentInstallments", table => table.HasCheckConstraint("CK_RepaymentInstallments_Amounts", "[Amount] > 0 AND [PaidAmount] >= 0 AND [PaidAmount] <= [Amount]"));
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Amount).HasPrecision(18, 2);
        builder.Property(x => x.PaidAmount).HasPrecision(18, 2);
        builder.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
        builder.HasIndex(x => new { x.BusinessId, x.DueDateUtc, x.Status });
        builder.HasIndex(x => new { x.RepaymentPlanId, x.SequenceNumber }).IsUnique();
    }
}

internal sealed class NotificationConfiguration : IEntityTypeConfiguration<AppNotification>
{
    public void Configure(EntityTypeBuilder<AppNotification> builder)
    {
        builder.ToTable("Notifications");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Title).HasMaxLength(160).IsRequired();
        builder.Property(x => x.Message).HasMaxLength(1000).IsRequired();
        builder.Property(x => x.Category).HasMaxLength(40).IsRequired();
        builder.Property(x => x.ActionUrl).HasMaxLength(500);
        builder.HasIndex(x => new { x.BusinessId, x.UserId, x.ReadAtUtc, x.CreatedAtUtc });
    }
}

internal sealed class NotificationPreferenceConfiguration : IEntityTypeConfiguration<NotificationPreference>
{
    public void Configure(EntityTypeBuilder<NotificationPreference> builder)
    {
        builder.ToTable("NotificationPreferences");
        builder.HasKey(x => x.Id);
        builder.HasIndex(x => new { x.BusinessId, x.UserId }).IsUnique();
    }
}

internal sealed class ReminderConfiguration : IEntityTypeConfiguration<Reminder>
{
    public void Configure(EntityTypeBuilder<Reminder> builder)
    {
        builder.ToTable("Reminders");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.RecipientName).HasMaxLength(120).IsRequired();
        builder.Property(x => x.RecipientAddress).HasMaxLength(256);
        builder.Property(x => x.Message).HasMaxLength(1000).IsRequired();
        builder.Property(x => x.Channel).HasConversion<string>().HasMaxLength(20);
        builder.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
        builder.Property(x => x.LastError).HasMaxLength(1000);
        builder.HasIndex(x => new { x.BusinessId, x.Status, x.ScheduledAtUtc });
        builder.HasOne(x => x.DebtTransaction).WithMany().HasForeignKey(x => x.DebtTransactionId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class AuditLogConfiguration : IEntityTypeConfiguration<AuditLog>
{
    public void Configure(EntityTypeBuilder<AuditLog> builder)
    {
        builder.ToTable("AuditLogs");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.EntityType).HasMaxLength(80).IsRequired();
        builder.Property(x => x.Action).HasMaxLength(80).IsRequired();
        builder.Property(x => x.Description).HasMaxLength(1000).IsRequired();
        builder.Property(x => x.IpAddress).HasMaxLength(64);
        builder.HasIndex(x => new { x.BusinessId, x.CreatedAtUtc });
        builder.HasIndex(x => new { x.BusinessId, x.EntityType, x.EntityId });
    }
}

internal sealed class AiConversationConfiguration : IEntityTypeConfiguration<AiConversation>
{
    public void Configure(EntityTypeBuilder<AiConversation> builder)
    {
        builder.ToTable("AiConversations");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Title).HasMaxLength(160).IsRequired();
        builder.Property(x => x.FeedbackComment).HasMaxLength(1000);
        builder.HasIndex(x => new { x.BusinessId, x.UserId, x.CreatedAtUtc });
        builder.HasMany(x => x.Messages).WithOne(x => x.Conversation).HasForeignKey(x => x.ConversationId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class AiMessageConfiguration : IEntityTypeConfiguration<AiMessage>
{
    public void Configure(EntityTypeBuilder<AiMessage> builder)
    {
        builder.ToTable("AiMessages");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Role).HasMaxLength(20).IsRequired();
        builder.Property(x => x.Content).HasMaxLength(8000).IsRequired();
        builder.Property(x => x.Provider).HasMaxLength(80).IsRequired();
        builder.Property(x => x.ContextJson).HasColumnType("nvarchar(max)");
        builder.HasIndex(x => new { x.BusinessId, x.ConversationId, x.CreatedAtUtc });
    }
}
