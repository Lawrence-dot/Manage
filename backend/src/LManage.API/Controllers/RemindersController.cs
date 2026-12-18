using LManage.Application.Abstractions;
using LManage.Application.Contracts;
using LManage.Domain.Entities;
using LManage.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LManage.API.Controllers;

[ApiController]
[Authorize]
[Route("api/reminders")]
public sealed class RemindersController(IAppDbContext db, ICurrentBusiness current) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<PagedResult<ReminderResponse>>> GetAll(
        [FromQuery] PagedQuery request, [FromQuery] ReminderStatus? status, CancellationToken ct)
    {
        if (request.FromUtc.HasValue && request.ToUtc.HasValue && request.FromUtc.Value > request.ToUtc.Value)
            return BadRequest(new { message = "FromUtc cannot be later than ToUtc." });
        var query = db.Reminders.Where(x => x.BusinessId == current.BusinessId);
        if (status.HasValue) query = query.Where(x => x.Status == status.Value);
        if (request.FromUtc.HasValue) query = query.Where(x => x.ScheduledAtUtc >= request.FromUtc.Value);
        if (request.ToUtc.HasValue) query = query.Where(x => x.ScheduledAtUtc <= request.ToUtc.Value);
        var total = await query.CountAsync(ct);
        var reminders = await query.OrderByDescending(x => x.ScheduledAtUtc)
            .Skip((request.Page - 1) * request.PageSize).Take(request.PageSize).ToListAsync(ct);
        return Ok(new PagedResult<ReminderResponse>(request.Page, request.PageSize, total,
            (int)Math.Ceiling(total / (double)request.PageSize), reminders.Select(ToResponse).ToList()));
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<ReminderResponse>> GetById(Guid id, CancellationToken ct)
    {
        var reminder = await db.Reminders.SingleOrDefaultAsync(x => x.BusinessId == current.BusinessId && x.Id == id, ct);
        return reminder is null ? NotFound() : Ok(ToResponse(reminder));
    }

    [HttpPost]
    public async Task<ActionResult<ReminderResponse>> Create(CreateReminderRequest request, CancellationToken ct)
    {
        if (!Enum.IsDefined(request.Channel)) return BadRequest(new { message = "Unsupported reminder channel." });
        if (request.DebtTransactionId.HasValue)
        {
            var debt = await db.DebtTransactions.SingleOrDefaultAsync(x => x.BusinessId == current.BusinessId
                && x.Id == request.DebtTransactionId.Value, ct);
            if (debt is null) return NotFound(new { message = "Linked debt transaction not found." });
        }
        var reminder = new Reminder
        {
            BusinessId = current.BusinessId,
            CreatedByUserId = current.UserId,
            DebtTransactionId = request.DebtTransactionId,
            RecipientName = request.RecipientName.Trim(),
            RecipientAddress = request.RecipientAddress?.Trim(),
            Message = request.Message.Trim(),
            Channel = request.Channel,
            ScheduledAtUtc = request.ScheduledAtUtc == default ? DateTime.UtcNow : request.ScheduledAtUtc.ToUniversalTime(),
            Status = ReminderStatus.Pending
        };
        db.Reminders.Add(reminder);
        await db.SaveChangesAsync(ct);
        return CreatedAtAction(nameof(GetById), new { id = reminder.Id }, ToResponse(reminder));
    }

    [HttpPost("{id:guid}/send")]
    public async Task<ActionResult<ReminderQueueResponse>> Send(Guid id, CancellationToken ct)
    {
        var reminder = await db.Reminders.SingleOrDefaultAsync(x => x.BusinessId == current.BusinessId && x.Id == id, ct);
        if (reminder is null) return NotFound();
        if (reminder.Status is ReminderStatus.Sent or ReminderStatus.Cancelled)
            return Conflict(new { message = $"Reminder is already {reminder.Status}." });

        // In-app delivery is implemented directly. External channels must not be marked sent
        // until an email/SMS/WhatsApp provider is configured and confirms delivery.
        if (reminder.Channel != ReminderChannel.InApp)
        {
            reminder.LastError = $"No {reminder.Channel} delivery provider is configured. The reminder remains pending.";
            await db.SaveChangesAsync(ct);
            return StatusCode(StatusCodes.Status501NotImplemented,
                new { message = reminder.LastError, reminderId = reminder.Id, status = reminder.Status.ToString() });
        }

        var preferences = await db.NotificationPreferences.SingleOrDefaultAsync(x =>
            x.BusinessId == current.BusinessId && x.UserId == current.UserId, ct);
        if (preferences is not null && !preferences.InAppEnabled)
            return Conflict(new { message = "In-app notifications are disabled in notification preferences." });

        db.Notifications.Add(new AppNotification
        {
            BusinessId = current.BusinessId, UserId = current.UserId,
            Title = "Payment reminder", Message = reminder.Message, Category = "Reminder"
        });
        reminder.Status = ReminderStatus.Sent;
        reminder.ProcessedAtUtc = DateTime.UtcNow;
        reminder.LastError = null;
        await db.SaveChangesAsync(ct);
        return Ok(new ReminderQueueResponse(reminder.Id, reminder.Status, "In-app reminder created."));
    }

    [HttpPost("{id:guid}/cancel")]
    public async Task<IActionResult> Cancel(Guid id, CancellationToken ct)
    {
        var reminder = await db.Reminders.SingleOrDefaultAsync(x => x.BusinessId == current.BusinessId && x.Id == id, ct);
        if (reminder is null) return NotFound();
        if (reminder.Status is ReminderStatus.Sent or ReminderStatus.Cancelled)
            return Conflict(new { message = $"A {reminder.Status.ToString().ToLowerInvariant()} reminder cannot be cancelled." });
        reminder.Status = ReminderStatus.Cancelled;
        reminder.UpdatedAtUtc = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    private static ReminderResponse ToResponse(Reminder x) => new(
        x.Id, x.DebtTransactionId, x.RecipientName, x.RecipientAddress, x.Message,
        x.Channel, x.Status, x.ScheduledAtUtc, x.ProcessedAtUtc, x.LastError);
}
