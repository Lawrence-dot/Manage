namespace LManage.Application.Abstractions;

public interface ICounterpartySelectionTokenService
{
    string Create(
        string entityType,
        Guid entityId,
        Guid businessId,
        Guid userId,
        TimeSpan lifetime);

    bool TryResolve(
        string token,
        string expectedEntityType,
        Guid businessId,
        Guid userId,
        out Guid entityId);
}
