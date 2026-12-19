using LManage.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LManage.Infrastructure.Persistence;

internal sealed class AiTransactionBatchConfiguration
    : IEntityTypeConfiguration<AiTransactionBatch>
{
    public void Configure(EntityTypeBuilder<AiTransactionBatch> builder)
    {
        builder.ToTable("AiTransactionBatches");

        builder.HasKey(x => x.Id);

        builder.Property(x => x.Status)
            .HasConversion<string>()
            .HasMaxLength(30)
            .IsRequired();

        builder.Property(x => x.RowVersion)
            .IsRowVersion();

        builder.HasIndex(x => new
        {
            x.BusinessId,
            x.UserId,
            x.Status,
            x.ExpiresAtUtc
        });

        builder.HasIndex(x => new
        {
            x.BusinessId,
            x.ConversationId
        });

        builder.HasOne(x => x.Business)
            .WithMany()
            .HasForeignKey(x => x.BusinessId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.Conversation)
            .WithMany()
            .HasForeignKey(x => x.ConversationId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasMany(x => x.Items)
            .WithOne(x => x.Batch)
            .HasForeignKey(x => x.BatchId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}