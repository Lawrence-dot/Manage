namespace LManage.Application.Abstractions;

public interface ICurrentBusiness
{
    Guid UserId { get; }
    Guid BusinessId { get; }
}
