using LManage.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LManage.Infrastructure.Persistence;

internal sealed class AiTransactionDraftItemConfiguration
    : IEntityTypeConfiguration<AiTransactionDraftItem>
{
    public void Configure(EntityTypeBuilder<AiTransactionDraftItem> builder)
    {
        builder.ToTable("AiTransactionDraftItems", table =>
        {
            table.HasCheckConstraint(
                "CK_AiTransactionDraftItems_Amount_Positive",
                "[Amount] > 0");

            table.HasCheckConstraint(
                "CK_AiTransactionDraftItems_Counterparty",
                "([Direction] = 'Receivable' AND [CustomerId] IS NOT NULL AND [SupplierId] IS NULL) OR " +
                "([Direction] = 'Payable' AND [SupplierId] IS NOT NULL AND [CustomerId] IS NULL)");
        });

        builder.HasKey(x => x.Id);

        builder.Property(x => x.Direction)
            .HasConversion<string>()
            .HasMaxLength(20)
            .IsRequired();

        builder.Property(x => x.CounterpartyNameSnapshot)
            .HasMaxLength(120)
            .IsRequired();

        builder.Property(x => x.Amount)
            .HasPrecision(18, 2);

        builder.Property(x => x.Description)
            .HasMaxLength(250)
            .IsRequired();

        builder.HasIndex(x => new
        {
            x.BusinessId,
            x.BatchId
        });

        builder.HasIndex(x => x.DebtTransactionId)
            .IsUnique()
            .HasFilter("[DebtTransactionId] IS NOT NULL");

        builder.HasOne(x => x.Customer)
            .WithMany()
            .HasForeignKey(x => x.CustomerId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.Supplier)
            .WithMany()
            .HasForeignKey(x => x.SupplierId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.DebtTransaction)
            .WithMany()
            .HasForeignKey(x => x.DebtTransactionId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}