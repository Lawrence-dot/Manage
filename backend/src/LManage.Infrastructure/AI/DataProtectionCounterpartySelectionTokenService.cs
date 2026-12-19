using System.Security.Cryptography;
using LManage.Application.Abstractions;
using Microsoft.AspNetCore.DataProtection;

namespace LManage.Infrastructure.AI;

public sealed class DataProtectionCounterpartySelectionTokenService(
    IDataProtectionProvider dataProtectionProvider) : ICounterpartySelectionTokenService
{
    private readonly ITimeLimitedDataProtector protector = dataProtectionProvider
        .CreateProtector("LManage.AIAdvisor.CounterpartySelection.v1")
        .ToTimeLimitedDataProtector();

    public string Create(
        string entityType,
        Guid entityId,
        Guid businessId,
        Guid userId,
        TimeSpan lifetime)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(entityType);
        if (entityId == Guid.Empty || businessId == Guid.Empty || userId == Guid.Empty)
            throw new ArgumentException("Valid entity, business and user IDs are required.");
        if (lifetime <= TimeSpan.Zero)
            throw new ArgumentOutOfRangeException(nameof(lifetime));

        var payload = string.Join("|",
            entityType,
            businessId.ToString("N"),
            userId.ToString("N"),
            entityId.ToString("N"));

        return protector.Protect(payload, lifetime);
    }

    public bool TryResolve(
        string token,
        string expectedEntityType,
        Guid businessId,
        Guid userId,
        out Guid entityId)
    {
        entityId = Guid.Empty;

        if (string.IsNullOrWhiteSpace(token))
            return false;

        try
        {
            var payload = protector.Unprotect(token, out _);
            var parts = payload.Split('|');

            if (parts.Length != 4 ||
                !string.Equals(parts[0], expectedEntityType, StringComparison.Ordinal) ||
                !Guid.TryParseExact(parts[1], "N", out var tokenBusinessId) ||
                !Guid.TryParseExact(parts[2], "N", out var tokenUserId) ||
                !Guid.TryParseExact(parts[3], "N", out var tokenEntityId) ||
                tokenBusinessId != businessId ||
                tokenUserId != userId ||
                tokenEntityId == Guid.Empty)
            {
                return false;
            }

            entityId = tokenEntityId;
            return true;
        }
        catch (CryptographicException)
        {
            return false;
        }
    }
}
