using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using LManage.Application.Abstractions;

namespace LManage.Infrastructure.Auth;

public sealed class CurrentBusiness(IHttpContextAccessor httpContextAccessor) : ICurrentBusiness
{
    private ClaimsPrincipal User => httpContextAccessor.HttpContext?.User
        ?? throw new UnauthorizedAccessException("No authenticated request is available.");

    public Guid UserId => ReadGuid(ClaimTypes.NameIdentifier, "User identity is missing.");
    public Guid BusinessId => ReadGuid("business_id", "Business context is missing.");

    private Guid ReadGuid(string claimType, string error)
    {
        var value = User.FindFirst(claimType)?.Value;
        return Guid.TryParse(value, out var id) ? id : throw new UnauthorizedAccessException(error);
    }
}
