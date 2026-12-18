using LManage.Application.Abstractions;
using LManage.Application.Contracts;
using LManage.Infrastructure.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LManage.API.Controllers;

[ApiController]
[Authorize]
[Route("api/users")]
public sealed class UsersController(
    UserManager<ApplicationUser> userManager,
    IAppDbContext db,
    ICurrentBusiness current) : ControllerBase
{
    [HttpGet("me")]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<UserProfileResponse>> GetMyProfile(CancellationToken ct)
    {
        var user = await userManager.FindByIdAsync(current.UserId.ToString());
        if (user is null || user.BusinessId != current.BusinessId) return NotFound();

        var businessName = await db.Businesses.AsNoTracking()
            .Where(x => x.Id == current.BusinessId)
            .Select(x => x.Name)
            .SingleOrDefaultAsync(ct);

        if (businessName is null) return NotFound(new { message = "The business profile could not be found." });
        return Ok(ToResponse(user, businessName));
    }

    [HttpPut("me")]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<UserProfileResponse>> UpdateMyProfile(
        UpdateUserProfileRequest request,
        CancellationToken ct)
    {
        var user = await userManager.FindByIdAsync(current.UserId.ToString());
        if (user is null || user.BusinessId != current.BusinessId) return NotFound();

        var profileImageUrl = request.ProfileImageUrl?.Trim();
        if (!string.IsNullOrWhiteSpace(profileImageUrl) && !IsHttpUrl(profileImageUrl))
            return BadRequest(new { message = "ProfileImageUrl must be an absolute HTTP or HTTPS URL." });

        user.FullName = request.FullName.Trim();
        user.PhoneNumber = string.IsNullOrWhiteSpace(request.PhoneNumber) ? null : request.PhoneNumber.Trim();
        user.PreferredLanguage = request.PreferredLanguage.Trim().ToLowerInvariant();
        user.ProfileImageUrl = string.IsNullOrWhiteSpace(profileImageUrl) ? null : profileImageUrl;
        user.UpdatedAtUtc = DateTime.UtcNow;

        var updateResult = await userManager.UpdateAsync(user);
        if (!updateResult.Succeeded)
        {
            return BadRequest(new
            {
                message = "The profile could not be updated.",
                errors = updateResult.Errors.Select(x => new { x.Code, x.Description })
            });
        }

        var businessName = await db.Businesses.AsNoTracking()
            .Where(x => x.Id == current.BusinessId)
            .Select(x => x.Name)
            .SingleOrDefaultAsync(ct);

        if (businessName is null) return NotFound(new { message = "The business profile could not be found." });
        return Ok(ToResponse(user, businessName));
    }

    [HttpPut("me/password")]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ChangePasswordResponse>> ChangePassword(
        ChangePasswordRequest request,
        CancellationToken ct)
    {
        var user = await userManager.FindByIdAsync(current.UserId.ToString());
        if (user is null || user.BusinessId != current.BusinessId) return NotFound();

        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        var changeResult = await userManager.ChangePasswordAsync(user, request.CurrentPassword, request.NewPassword);
        if (!changeResult.Succeeded)
        {
            await transaction.RollbackAsync(ct);
            return BadRequest(new
            {
                message = "The password could not be changed.",
                errors = changeResult.Errors.Select(x => new { x.Code, x.Description })
            });
        }

        var now = DateTime.UtcNow;
        var activeRefreshTokens = await db.RefreshTokens
            .Where(x => x.UserId == user.Id && x.RevokedAtUtc == null)
            .ToListAsync(ct);

        foreach (var refreshToken in activeRefreshTokens)
            refreshToken.RevokedAtUtc = now;

        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);

        return Ok(new ChangePasswordResponse("Password changed successfully. Please sign in again on your devices."));
    }

    private static bool IsHttpUrl(string value)
        => Uri.TryCreate(value, UriKind.Absolute, out var uri)
           && (uri.Scheme == Uri.UriSchemeHttps || uri.Scheme == Uri.UriSchemeHttp);

    private static UserProfileResponse ToResponse(ApplicationUser user, string businessName)
        => new(
            user.Id,
            user.BusinessId,
            user.FullName,
            user.Email ?? string.Empty,
            user.PhoneNumber,
            user.PreferredLanguage,
            user.ProfileImageUrl,
            businessName,
            user.CreatedAtUtc,
            user.LastLoginAtUtc);
}
