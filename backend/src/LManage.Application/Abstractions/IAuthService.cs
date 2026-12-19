using LManage.Application.Contracts;

namespace LManage.Application.Abstractions;

public interface IAuthService
{
    Task<RegistrationFlowResult> RequestEmailVerificationAsync(
        RequestEmailVerificationRequest request,
        CancellationToken cancellationToken);

    Task<RegistrationFlowResult> ConfirmEmailVerificationAsync(
        ConfirmEmailVerificationRequest request,
        CancellationToken cancellationToken);

    Task<AuthOperationResult> RegisterAsync(
        RegisterRequest request,
        CancellationToken cancellationToken);

    Task<AuthOperationResult> LoginAsync(
        LoginRequest request,
        CancellationToken cancellationToken);

    Task<AuthOperationResult> RefreshAsync(
        string? refreshToken,
        CancellationToken cancellationToken);

    Task RevokeAsync(
        string? refreshToken,
        CancellationToken cancellationToken);
}