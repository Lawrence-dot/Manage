using LManage.Application.Abstractions;
using LManage.Application.Contracts;
using LManage.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LManage.API.Controllers;

[ApiController]
[Authorize]
[Route("api/notification-preferences")]
public sealed class NotificationPreferencesController(IAppDbContext db, ICurrentBusiness current) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<NotificationPreferencesResponse>> Get(CancellationToken ct)
    {
        var preferences = await db.NotificationPreferences.SingleOrDefaultAsync(x =>
            x.BusinessId == current.BusinessId && x.UserId == current.UserId, ct);
        return Ok(preferences is null ? DefaultResponse() : ToResponse(preferences));
    }

    [HttpPut]
    public async Task<ActionResult<NotificationPreferencesResponse>> Update(UpdateNotificationPreferencesRequest request, CancellationToken ct)
    {
        var preferences = await GetOrCreate(ct);
        preferences.InAppEnabled = request.InAppEnabled;
        preferences.EmailEnabled = request.EmailEnabled;
        preferences.SmsEnabled = request.SmsEnabled;
        preferences.WhatsAppEnabled = request.WhatsAppEnabled;
        preferences.CustomerDueRemindersEnabled = request.CustomerDueRemindersEnabled;
        preferences.SupplierDueRemindersEnabled = request.SupplierDueRemindersEnabled;
        preferences.CreditLimitAlertsEnabled = request.CreditLimitAlertsEnabled;
        preferences.DailySummaryEnabled = request.DailySummaryEnabled;
        preferences.UpdatedAtUtc = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        return Ok(ToResponse(preferences));
    }

    private async Task<NotificationPreference> GetOrCreate(CancellationToken ct)
    {
        var preferences = await db.NotificationPreferences.SingleOrDefaultAsync(x =>
            x.BusinessId == current.BusinessId && x.UserId == current.UserId, ct);
        if (preferences is not null) return preferences;
        preferences = new NotificationPreference { BusinessId = current.BusinessId, UserId = current.UserId };
        db.NotificationPreferences.Add(preferences);
        return preferences;
    }

    private static NotificationPreferencesResponse DefaultResponse() => new(
        true, false, false, false, true, true, true, false);

    private static NotificationPreferencesResponse ToResponse(NotificationPreference x) => new(
        x.InAppEnabled, x.EmailEnabled, x.SmsEnabled, x.WhatsAppEnabled,
        x.CustomerDueRemindersEnabled, x.SupplierDueRemindersEnabled,
        x.CreditLimitAlertsEnabled, x.DailySummaryEnabled);
}
