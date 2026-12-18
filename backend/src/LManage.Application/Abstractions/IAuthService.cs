using LManage.Application.Contracts;

namespace LManage.Application.Abstractions;

public interface IAuthService
{
    Task<AuthOperationResult> RegisterAsync(RegisterRequest request, CancellationToken cancellationToken);
    Task<AuthOperationResult> LoginAsync(LoginRequest request, CancellationToken cancellationToken);
    Task<AuthOperationResult> RefreshAsync(string? refreshToken, CancellationToken cancellationToken);
    Task RevokeAsync(string? refreshToken, CancellationToken cancellationToken);
}
