using LManage.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LManage.Infrastructure.Persistence;

public sealed class DailyDigestDeliveryConfiguration
    : IEntityTypeConfiguration<DailyDigestDelivery>
{
    public void Configure(EntityTypeBuilder<DailyDigestDelivery> builder)
    {
        builder.ToTable("daily_digest_deliveries");

        builder.HasKey(x => x.Id);

        builder.Property(x => x.LocalDate)
            .HasColumnType("date")
            .IsRequired();

        builder.Property(x => x.DeliverySlot)
            .HasMaxLength(20)
            .IsRequired();

        builder.Property(x => x.LastError)
            .HasMaxLength(2000);

        builder.Property(x => x.LastAttemptAtUtc)
            .IsRequired();

        builder.HasIndex(x => new
            {
                x.UserId,
                x.LocalDate,
                x.DeliverySlot
            })
            .IsUnique();

        builder.HasIndex(x => new
        {
            x.BusinessId,
            x.LocalDate
        });
    }
}