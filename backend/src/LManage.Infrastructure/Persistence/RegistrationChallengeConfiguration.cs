
using LManage.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LManage.Infrastructure.Persistence;

internal sealed class RegistrationChallengeConfiguration
    : IEntityTypeConfiguration<RegistrationChallenge>
{
    public void Configure(EntityTypeBuilder<RegistrationChallenge> builder)
    {
        builder.ToTable("RegistrationChallenges");

        builder.HasKey(x => x.Id);

        builder.Property(x => x.Email)
            .HasMaxLength(256)
            .IsRequired();

        builder.Property(x => x.NormalizedEmail)
            .HasMaxLength(256)
            .IsRequired();

        builder.Property(x => x.VerificationCodeHash)
            .HasMaxLength(64);

        builder.Property(x => x.RegistrationTokenHash)
            .HasMaxLength(64);

        // One active registration challenge per normalized email.
        builder.HasIndex(x => x.NormalizedEmail)
            .IsUnique();

        builder.HasIndex(x => x.VerificationCodeExpiresAtUtc);

        builder.HasIndex(x => x.RegistrationTokenExpiresAtUtc);
    }
}
