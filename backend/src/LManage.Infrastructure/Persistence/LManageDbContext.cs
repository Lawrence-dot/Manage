using LManage.Application.Abstractions;
using LManage.Domain.Entities;
using LManage.Infrastructure.Auth;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using LManage.Domain.Entities;

namespace LManage.Infrastructure.Persistence;

public sealed class LManageDbContext(
    DbContextOptions<LManageDbContext> options)
    : IdentityDbContext<ApplicationUser, IdentityRole<Guid>, Guid>(options),
      IAppDbContext
{
    public DbSet<Business> Businesses => Set<Business>();

    public DbSet<Customer> Customers => Set<Customer>();

    public DbSet<Supplier> Suppliers => Set<Supplier>();

    public DbSet<DebtTransaction> DebtTransactions => Set<DebtTransaction>();

    public DbSet<Payment> Payments => Set<Payment>();

    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();

    public DbSet<RegistrationChallenge> RegistrationChallenges
        => Set<RegistrationChallenge>();

    public DbSet<DebtAdjustment> DebtAdjustments => Set<DebtAdjustment>();

    public DbSet<CreditLimitHistory> CreditLimitHistories
        => Set<CreditLimitHistory>();

    public DbSet<CreditScoreHistory> CreditScoreHistories
        => Set<CreditScoreHistory>();

    public DbSet<RepaymentPlan> RepaymentPlans => Set<RepaymentPlan>();

    public DbSet<RepaymentInstallment> RepaymentInstallments
        => Set<RepaymentInstallment>();

    public DbSet<AppNotification> Notifications => Set<AppNotification>();

    public DbSet<NotificationPreference> NotificationPreferences
        => Set<NotificationPreference>();

    public DbSet<Reminder> Reminders => Set<Reminder>();

    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();

    public DbSet<AiConversation> AiConversations => Set<AiConversation>();

    public DbSet<AiMessage> AiMessages => Set<AiMessage>();
    public DbSet<AiTransactionBatch> AiTransactionBatches
    => Set<AiTransactionBatch>();

    public DbSet<AiTransactionDraftItem> AiTransactionDraftItems
        => Set<AiTransactionDraftItem>();

    public DbSet<DailyDigestDelivery> DailyDigestDeliveries
    => Set<DailyDigestDelivery>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);

        builder.ApplyConfigurationsFromAssembly(
            typeof(LManageDbContext).Assembly);

        builder.Entity<RefreshToken>()
            .HasOne<ApplicationUser>()
            .WithMany()
            .HasForeignKey(x => x.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.Entity<ApplicationUser>(entity =>
        {
            entity.Property(x => x.FullName)
                .HasMaxLength(120)
                .IsRequired();

            entity.Property(x => x.PreferredLanguage)
                .HasMaxLength(10)
                .IsRequired();

            entity.Property(x => x.ProfileImageUrl)
                .HasMaxLength(500);

            entity.Property(x => x.CreatedAtUtc)
                .IsRequired();

            entity.HasIndex(x => x.BusinessId);

            entity.HasIndex(x => new
            {
                x.BusinessId,
                x.IsActive
            });

            entity.HasOne(x => x.Business)
                .WithMany()
                .HasForeignKey(x => x.BusinessId)
                .IsRequired()
                .OnDelete(DeleteBehavior.Restrict);
        });
    }
}