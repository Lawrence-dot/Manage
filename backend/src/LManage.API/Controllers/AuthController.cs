
using LManage.Application.Abstractions;
using LManage.Application.Contracts;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LManage.API.Controllers;

[ApiController]
[Route("api/auth")]
public sealed class AuthController(
    IAuthService authService,
    IConfiguration configuration,
    IWebHostEnvironment environment) : ControllerBase
{
    // STEP 1: Request email verification code.

    [AllowAnonymous]
    [HttpPost("registration/request-verification")]
    [ProducesResponseType<RegistrationFlowResponse>(
        StatusCodes.Status200OK)]
    public async Task<IActionResult> RequestEmailVerification(
        RequestEmailVerificationRequest request,
        CancellationToken cancellationToken)
    {
        var result = await authService.RequestEmailVerificationAsync(
            request,
            cancellationToken);

        if (!result.Succeeded)
        {
            return StatusCode(
                StatusCodes.Status503ServiceUnavailable,
                new RegistrationFlowResponse(result.Message));
        }

        return Ok(
            new RegistrationFlowResponse(
                result.Message,
                result.RetryAfterSeconds));
    }

    // STEP 2: Confirm email and send registration code.

    [AllowAnonymous]
    [HttpPost("registration/confirm-email")]
    [ProducesResponseType<RegistrationFlowResponse>(
        StatusCodes.Status200OK)]
    [ProducesResponseType<RegistrationFlowResponse>(
        StatusCodes.Status400BadRequest)]
    [ProducesResponseType<RegistrationFlowResponse>(
        StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> ConfirmEmailVerification(
        ConfirmEmailVerificationRequest request,
        CancellationToken cancellationToken)
    {
        var result = await authService.ConfirmEmailVerificationAsync(
            request,
            cancellationToken);

        if (!result.Succeeded)
        {
            return StatusCode(
                result.FailureStatusCode,
                new RegistrationFlowResponse(result.Message));
        }

        return Ok(
            new RegistrationFlowResponse(
                result.Message,
                result.RetryAfterSeconds));
    }

    // STEP 3: Complete account registration.

    [AllowAnonymous]
    [HttpPost("register")]
    public async Task<IActionResult> Register(
        RegisterRequest request,
        CancellationToken cancellationToken)
    {
        var result = await authService.RegisterAsync(
            request,
            cancellationToken);

        if (!result.Succeeded || result.Tokens is null)
        {
            return BadRequest(new
            {
                message = result.Error
            });
        }

        SetRefreshCookie(result.Tokens.RefreshToken);

        return Ok(result.Tokens.Response);
    }

    // LOGIN.

    [AllowAnonymous]
    [HttpPost("login")]
    public async Task<IActionResult> Login(
        LoginRequest request,
        CancellationToken cancellationToken)
    {
        var result = await authService.LoginAsync(
            request,
            cancellationToken);

        if (!result.Succeeded || result.Tokens is null)
        {
            return Unauthorized(new
            {
                message = result.Error
            });
        }

        SetRefreshCookie(result.Tokens.RefreshToken);

        return Ok(result.Tokens.Response);
    }

    // REFRESH ACCESS TOKEN AND ROTATE REFRESH TOKEN.

    [AllowAnonymous]
    [HttpPost("refresh")]
    public async Task<IActionResult> Refresh(
        CancellationToken cancellationToken)
    {
        var refreshToken = Request.Cookies[CookieName];

        if (string.IsNullOrWhiteSpace(refreshToken))
        {
            DeleteRefreshCookie();

            return Unauthorized(new
            {
                message = "A refresh session is required."
            });
        }

        var result = await authService.RefreshAsync(
            refreshToken,
            cancellationToken);

        if (!result.Succeeded || result.Tokens is null)
        {
            DeleteRefreshCookie();

            return Unauthorized(new
            {
                message = result.Error
            });
        }

        SetRefreshCookie(result.Tokens.RefreshToken);

        return Ok(result.Tokens.Response);
    }

    // LOGOUT AND REVOKE REFRESH TOKEN.

    [AllowAnonymous]
    [HttpPost("logout")]
    public async Task<IActionResult> Logout(
        CancellationToken cancellationToken)
    {
        await authService.RevokeAsync(
            Request.Cookies[CookieName],
            cancellationToken);

        DeleteRefreshCookie();

        return NoContent();
    }

    private string CookieName =>
        configuration["Auth:RefreshCookie:Name"]
        ?? "lmanage_refresh";

    private void SetRefreshCookie(string token)
    {
        var options = CookieOptionsForRefresh();

        var refreshTokenDays = configuration.GetValue<int?>(
            "Jwt:RefreshTokenDays") ?? 30;

        options.MaxAge = TimeSpan.FromDays(refreshTokenDays);
        options.Expires = DateTimeOffset.UtcNow.AddDays(refreshTokenDays);

        Response.Cookies.Append(
            CookieName,
            token,
            options);
    }

    private void DeleteRefreshCookie()
    {
        Response.Cookies.Delete(
            CookieName,
            CookieOptionsForRefresh());
    }

    private CookieOptions CookieOptionsForRefresh()
    {
        var sameSiteValue =
            configuration["Auth:RefreshCookie:SameSite"];

        var sameSite = Enum.TryParse<SameSiteMode>(
            sameSiteValue,
            true,
            out var parsedSameSite)
                ? parsedSameSite
                : environment.IsProduction()
                    ? SameSiteMode.None
                    : SameSiteMode.Lax;

        var secure = configuration.GetValue<bool?>(
            "Auth:RefreshCookie:Secure")
            ?? environment.IsProduction();

        if (sameSite == SameSiteMode.None && !secure)
        {
            throw new InvalidOperationException(
                "Refresh cookies with SameSite=None must have Secure=true.");
        }

        return new CookieOptions
        {
            HttpOnly = true,
            Secure = secure,
            SameSite = sameSite,
            Path = "/api/auth",
            IsEssential = true
        };
    }
}
