using LManage.Application.Abstractions;
using LManage.Application.Contracts;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LManage.API.Controllers;

[ApiController]
[Route("api/auth")]
public sealed class AuthController(IAuthService authService, IConfiguration configuration) : ControllerBase
{
    [AllowAnonymous]
    [HttpPost("register")]
    public async Task<IActionResult> Register(RegisterRequest request, CancellationToken cancellationToken)
    {
        var result = await authService.RegisterAsync(request, cancellationToken);
        if (!result.Succeeded || result.Tokens is null) return BadRequest(new { message = result.Error });
        SetRefreshCookie(result.Tokens.RefreshToken);
        return Ok(result.Tokens.Response);
    }

    [AllowAnonymous]
    [HttpPost("login")]
    public async Task<IActionResult> Login(LoginRequest request, CancellationToken cancellationToken)
    {
        var result = await authService.LoginAsync(request, cancellationToken);
        if (!result.Succeeded || result.Tokens is null) return Unauthorized(new { message = result.Error });
        SetRefreshCookie(result.Tokens.RefreshToken);
        return Ok(result.Tokens.Response);
    }

    [AllowAnonymous]
    [HttpPost("refresh")]
    public async Task<IActionResult> Refresh(CancellationToken cancellationToken)
    {
        var result = await authService.RefreshAsync(Request.Cookies[CookieName], cancellationToken);
        if (!result.Succeeded || result.Tokens is null)
        {
            Response.Cookies.Delete(CookieName, CookieOptionsForRefresh());
            return Unauthorized(new { message = result.Error });
        }
        SetRefreshCookie(result.Tokens.RefreshToken);
        return Ok(result.Tokens.Response);
    }

    [AllowAnonymous]
    [HttpPost("logout")]
    public async Task<IActionResult> Logout(CancellationToken cancellationToken)
    {
        await authService.RevokeAsync(Request.Cookies[CookieName], cancellationToken);
        Response.Cookies.Delete(CookieName, CookieOptionsForRefresh());
        return NoContent();
    }

    private string CookieName => configuration["Auth:RefreshCookie:Name"] ?? "lmanage_refresh";

    private void SetRefreshCookie(string token)
    {
        var options = CookieOptionsForRefresh();
        options.MaxAge = TimeSpan.FromDays(int.TryParse(configuration["Jwt:RefreshTokenDays"], out var days) ? days : 30);
        Response.Cookies.Append(CookieName, token, options);
    }

    private CookieOptions CookieOptionsForRefresh()
    {
        var sameSiteValue = configuration["Auth:RefreshCookie:SameSite"] ?? "Lax";
        if (!Enum.TryParse<SameSiteMode>(sameSiteValue, true, out var sameSite)) sameSite = SameSiteMode.Lax;
        return new CookieOptions
        {
            HttpOnly = true,
            Secure = bool.TryParse(configuration["Auth:RefreshCookie:Secure"], out var secure) && secure,
            SameSite = sameSite,
            Path = "/api/auth",
            IsEssential = true
        };
    }
}
