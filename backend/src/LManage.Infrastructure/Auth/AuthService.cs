using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using LManage.Application.Abstractions;
using LManage.Application.Contracts;
using LManage.Domain.Entities;
using LManage.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace LManage.Infrastructure.Auth;

public sealed class AuthService(
    LManageDbContext db,
    UserManager<ApplicationUser> userManager,
    IOptions<JwtOptions> jwtOptions) : IAuthService
{
    private readonly JwtOptions _jwt = jwtOptions.Value;

    public async Task<AuthOperationResult> RegisterAsync(RegisterRequest request, CancellationToken cancellationToken)
    {
        var email = request.Email.Trim();
        if (await userManager.FindByEmailAsync(email) is not null)
            return AuthOperationResult.Failure("An account with this email already exists.");

        var business = new Business { Name = request.BusinessName.Trim(), PhoneNumber = request.PhoneNumber?.Trim() };
        db.Businesses.Add(business);
        await db.SaveChangesAsync(cancellationToken);

        var user = new ApplicationUser
        {
            Id = Guid.NewGuid(),
            UserName = email,
            Email = email,
            PhoneNumber = request.PhoneNumber,
            FullName = request.FullName.Trim(),
            BusinessId = business.Id,
            PreferredLanguage = string.IsNullOrWhiteSpace(request.PreferredLanguage)
                ? "en"
                : request.PreferredLanguage.Trim().ToLowerInvariant(),
            CreatedAtUtc = DateTime.UtcNow,
            LastLoginAtUtc = DateTime.UtcNow,
            IsActive = true,
            EmailConfirmed = false
        };

        var created = await userManager.CreateAsync(user, request.Password);
        if (!created.Succeeded)
        {
            db.Businesses.Remove(business);
            await db.SaveChangesAsync(cancellationToken);
            return AuthOperationResult.Failure(string.Join(" ", created.Errors.Select(x => x.Description)));
        }

        return AuthOperationResult.Success(await CreateTokensAsync(user, business.Name, cancellationToken));
    }

    public async Task<AuthOperationResult> LoginAsync(LoginRequest request, CancellationToken cancellationToken)
    {
        var user = await userManager.FindByEmailAsync(request.Email.Trim());
        if (user is null || !await userManager.CheckPasswordAsync(user, request.Password))
            return AuthOperationResult.Failure("The email or password is incorrect.");
        if (!user.IsActive)
            return AuthOperationResult.Failure("This account is inactive. Contact support for assistance.");

        user.LastLoginAtUtc = DateTime.UtcNow;
        var updateResult = await userManager.UpdateAsync(user);
        if (!updateResult.Succeeded)
            return AuthOperationResult.Failure("The account could not be updated. Please try again.");

        var business = await db.Businesses.AsNoTracking()
            .SingleOrDefaultAsync(x => x.Id == user.BusinessId, cancellationToken);
        if (business is null)
            return AuthOperationResult.Failure("The business account could not be found.");

        return AuthOperationResult.Success(await CreateTokensAsync(user, business.Name, cancellationToken));
    }

    public async Task<AuthOperationResult> RefreshAsync(string? refreshToken, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(refreshToken))
            return AuthOperationResult.Failure("A refresh session is required. Please sign in again.");

        var hash = HashToken(refreshToken);
        var stored = await db.RefreshTokens.SingleOrDefaultAsync(x => x.TokenHash == hash, cancellationToken);
        if (stored is null || stored.RevokedAtUtc is not null || stored.ExpiresAtUtc <= DateTime.UtcNow)
            return AuthOperationResult.Failure("The refresh session is invalid or expired. Please sign in again.");

        var user = await userManager.FindByIdAsync(stored.UserId.ToString());
        if (user is null)
            return AuthOperationResult.Failure("The account could not be found. Please sign in again.");
        if (!user.IsActive)
            return AuthOperationResult.Failure("This account is inactive. Please contact support.");

        var business = await db.Businesses.AsNoTracking()
            .SingleOrDefaultAsync(x => x.Id == user.BusinessId, cancellationToken);
        if (business is null)
            return AuthOperationResult.Failure("The business account could not be found.");

        // Rotate the refresh token: the previous token cannot be reused after this save.
        stored.RevokedAtUtc = DateTime.UtcNow;
        var tokens = await CreateTokensAsync(user, business.Name, cancellationToken);
        return AuthOperationResult.Success(tokens);
    }

    public async Task RevokeAsync(string? refreshToken, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(refreshToken)) return;
        var hash = HashToken(refreshToken);
        var stored = await db.RefreshTokens.SingleOrDefaultAsync(x => x.TokenHash == hash, cancellationToken);
        if (stored is null || stored.RevokedAtUtc is not null) return;
        stored.RevokedAtUtc = DateTime.UtcNow;
        await db.SaveChangesAsync(cancellationToken);
    }

    private async Task<AuthTokenResult> CreateTokensAsync(ApplicationUser user, string businessName, CancellationToken cancellationToken)
    {
        var now = DateTime.UtcNow;
        var expires = now.AddMinutes(_jwt.AccessTokenMinutes);
        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new(ClaimTypes.Name, user.FullName),
            new(ClaimTypes.Email, user.Email ?? string.Empty),
            new("business_id", user.BusinessId.ToString()),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString())
        };

        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_jwt.Secret));
        var credentials = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);
        var jwt = new JwtSecurityToken(_jwt.Issuer, _jwt.Audience, claims,
            notBefore: now, expires: expires, signingCredentials: credentials);
        var accessToken = new JwtSecurityTokenHandler().WriteToken(jwt);

        var rawRefreshToken = Convert.ToBase64String(RandomNumberGenerator.GetBytes(64));
        db.RefreshTokens.Add(new RefreshToken
        {
            UserId = user.Id,
            TokenHash = HashToken(rawRefreshToken),
            ExpiresAtUtc = now.AddDays(_jwt.RefreshTokenDays)
        });
        await db.SaveChangesAsync(cancellationToken);

        var response = new AuthTokenResponse(accessToken, expires,
            new AuthUser(user.Id, user.BusinessId, user.FullName, user.Email ?? string.Empty, businessName,
                user.PhoneNumber, user.PreferredLanguage, user.ProfileImageUrl));
        return new AuthTokenResult(response, rawRefreshToken);
    }

    private static string HashToken(string token)
        => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
}
