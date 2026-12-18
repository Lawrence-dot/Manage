using LManage.Application.Abstractions;
using LManage.Application.Contracts;
using LManage.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LManage.API.Controllers;

[ApiController]
[Authorize]
[Route("api/notifications")]
public sealed class NotificationsController(IAppDbContext db, ICurrentBusiness current) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<PagedResult<NotificationResponse>>> GetAll([FromQuery] PagedQuery request, [FromQuery] bool? unreadOnly, CancellationToken ct)
    {
        if (request.FromUtc.HasValue && request.ToUtc.HasValue && request.FromUtc.Value > request.ToUtc.Value)
            return BadRequest(new { message = "FromUtc cannot be later than ToUtc." });
        var query = db.Notifications.Where(x => x.BusinessId == current.BusinessId && x.UserId == current.UserId);
        if (unreadOnly == true) query = query.Where(x => x.ReadAtUtc == null);
        if (request.FromUtc.HasValue) query = query.Where(x => x.CreatedAtUtc >= request.FromUtc.Value);
        if (request.ToUtc.HasValue) query = query.Where(x => x.CreatedAtUtc <= request.ToUtc.Value);
        var total = await query.CountAsync(ct);
        var items = await query.OrderByDescending(x => x.CreatedAtUtc)
            .Skip((request.Page - 1) * request.PageSize).Take(request.PageSize).ToListAsync(ct);
        return Ok(new PagedResult<NotificationResponse>(request.Page, request.PageSize, total,
            (int)Math.Ceiling(total / (double)request.PageSize), items.Select(ToResponse).ToList()));
    }

    [HttpGet("unread-count")]
    public async Task<ActionResult<object>> GetUnreadCount(CancellationToken ct)
    {
        var count = await db.Notifications.CountAsync(x => x.BusinessId == current.BusinessId
            && x.UserId == current.UserId && x.ReadAtUtc == null, ct);
        return Ok(new { unreadCount = count });
    }

    [HttpPost("{id:guid}/read")]
    public async Task<IActionResult> MarkRead(Guid id, CancellationToken ct)
    {
        var item = await db.Notifications.SingleOrDefaultAsync(x => x.Id == id
            && x.BusinessId == current.BusinessId && x.UserId == current.UserId, ct);
        if (item is null) return NotFound();
        item.ReadAtUtc ??= DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    [HttpPost("read-all")]
    public async Task<IActionResult> MarkAllRead(CancellationToken ct)
    {
        var unread = await db.Notifications.Where(x => x.BusinessId == current.BusinessId
            && x.UserId == current.UserId && x.ReadAtUtc == null).ToListAsync(ct);
        var now = DateTime.UtcNow;
        foreach (var item in unread) item.ReadAtUtc = now;
        await db.SaveChangesAsync(ct);
        return Ok(new { markedRead = unread.Count });
    }

    private static NotificationResponse ToResponse(AppNotification x) => new(
        x.Id, x.Title, x.Message, x.Category, x.ActionUrl, x.CreatedAtUtc, x.ReadAtUtc, x.ReadAtUtc.HasValue);
}
