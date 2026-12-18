using LManage.Application.Abstractions;
using LManage.Application.Contracts;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LManage.API.Controllers;

[ApiController]
[Authorize]
[Route("api/businesses")]
public sealed class BusinessesController(IAppDbContext db, ICurrentBusiness current) : ControllerBase
{
    [HttpGet("current")]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<BusinessProfileResponse>> GetCurrent(CancellationToken ct)
    {
        var business = await db.Businesses.AsNoTracking()
            .SingleOrDefaultAsync(x => x.Id == current.BusinessId, ct);

        return business is null ? NotFound() : Ok(ToResponse(business));
    }

    [HttpPut("current")]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<BusinessProfileResponse>> UpdateCurrent(
        UpdateBusinessRequest request,
        CancellationToken ct)
    {
        var business = await db.Businesses
            .SingleOrDefaultAsync(x => x.Id == current.BusinessId, ct);

        if (business is null) return NotFound();

        business.Name = request.Name.Trim();
        business.CurrencyCode = request.CurrencyCode.Trim().ToUpperInvariant();
        business.PhoneNumber = string.IsNullOrWhiteSpace(request.PhoneNumber) ? null : request.PhoneNumber.Trim();
        business.Address = string.IsNullOrWhiteSpace(request.Address) ? null : request.Address.Trim();
        business.UpdatedAtUtc = DateTime.UtcNow;

        await db.SaveChangesAsync(ct);
        return Ok(ToResponse(business));
    }

    private static BusinessProfileResponse ToResponse(LManage.Domain.Entities.Business business)
        => new(
            business.Id,
            business.Name,
            business.CurrencyCode,
            business.PhoneNumber,
            business.Address,
            business.CreatedAtUtc,
            business.UpdatedAtUtc);
}
