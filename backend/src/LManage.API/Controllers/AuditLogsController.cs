using LManage.Application.Abstractions;
using LManage.Application.Contracts;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LManage.API.Controllers;

[ApiController]
[Authorize]
[Route("api/audit-logs")]
public sealed class AuditLogsController(IAppDbContext db, ICurrentBusiness current) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<PagedResult<AuditLogResponse>>> GetAll(
        [FromQuery] PagedQuery request, [FromQuery] string? entityType, CancellationToken ct)
    {
        if (request.FromUtc.HasValue && request.ToUtc.HasValue && request.FromUtc.Value > request.ToUtc.Value)
            return BadRequest(new { message = "FromUtc cannot be later than ToUtc." });
        var query = db.AuditLogs.Where(x => x.BusinessId == current.BusinessId);
        if (!string.IsNullOrWhiteSpace(entityType)) query = query.Where(x => x.EntityType == entityType.Trim());
        if (request.FromUtc.HasValue) query = query.Where(x => x.CreatedAtUtc >= request.FromUtc.Value);
        if (request.ToUtc.HasValue) query = query.Where(x => x.CreatedAtUtc <= request.ToUtc.Value);
        var total = await query.CountAsync(ct);
        var rows = await query.OrderByDescending(x => x.CreatedAtUtc)
            .Skip((request.Page - 1) * request.PageSize).Take(request.PageSize).ToListAsync(ct);
        var items = rows.Select(x => new AuditLogResponse(x.Id, x.UserId, x.EntityType, x.EntityId,
            x.Action, x.Description, x.IpAddress, x.CreatedAtUtc)).ToList();
        return Ok(new PagedResult<AuditLogResponse>(request.Page, request.PageSize, total,
            (int)Math.Ceiling(total / (double)request.PageSize), items));
    }
}
