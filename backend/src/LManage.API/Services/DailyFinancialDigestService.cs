
using System.Globalization;
using LManage.API.Helpers;
using LManage.Application.Abstractions;
using LManage.Domain.Entities;
using LManage.Domain.Enums;
using LManage.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace LManage.API.Services;

public sealed class DailyFinancialDigestService(
    IServiceScopeFactory scopeFactory,
    ILogger<DailyFinancialDigestService> logger)
    : BackgroundService
{
    private static readonly TimeSpan NigeriaOffset = TimeSpan.FromHours(1);
    private static readonly TimeOnly MorningSendTime = new(9, 0);
    private static readonly TimeOnly AfternoonSendTime = new(16, 0);
    private static readonly TimeSpan RetryInterval = TimeSpan.FromMinutes(15);

    protected override async Task ExecuteAsync(
        CancellationToken stoppingToken)
    {
        logger.LogInformation(
            "Daily financial digest service started. Scheduled for 9:00 AM and 4:00 PM Nigeria time.");

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                var localNow = DateTimeOffset.UtcNow.ToOffset(NigeriaOffset);
                var localDate = DateOnly.FromDateTime(localNow.DateTime);
                var localTime = TimeOnly.FromDateTime(localNow.DateTime);

                if (localTime >= MorningSendTime)
                {
                    await ProcessDailyDigestsAsync(
                        localDate,
                        "Morning",
                        stoppingToken);
                }

                if (localTime >= AfternoonSendTime)
                {
                    await ProcessDailyDigestsAsync(
                        localDate,
                        "Afternoon",
                        stoppingToken);
                }

                await Task.Delay(
                    TimeSpan.FromMinutes(1),
                    stoppingToken);
            }
            catch (OperationCanceledException)
                when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception exception)
            {
                logger.LogError(
                    exception,
                    "An error occurred while processing daily financial digests.");

                await Task.Delay(
                    TimeSpan.FromMinutes(1),
                    stoppingToken);
            }
        }
    }

    private async Task ProcessDailyDigestsAsync(
        DateOnly localDate,
        string deliverySlot,
        CancellationToken ct)
    {
        await using var scope = scopeFactory.CreateAsyncScope();

        var db = scope.ServiceProvider
            .GetRequiredService<LManageDbContext>();

        var emailSender = scope.ServiceProvider
            .GetRequiredService<IEmailSender>();

        var recipients = await (
            from preference in db.NotificationPreferences.AsNoTracking()
            join user in db.Users.AsNoTracking()
                on preference.UserId equals user.Id
            join business in db.Businesses.AsNoTracking()
                on preference.BusinessId equals business.Id
            where preference.EmailEnabled
                  && preference.DailySummaryEnabled
                  && user.IsActive
                  && user.BusinessId == preference.BusinessId
                  && user.Email != null
                  && user.Email != ""
            select new DigestRecipient(
                user.Id,
                user.BusinessId,
                user.Email!,
                user.FullName,
                business.Name,
                business.CurrencyCode
            )
        ).ToListAsync(ct);

        if (recipients.Count == 0)
            return;

        foreach (var businessGroup in recipients.GroupBy(x => x.BusinessId))
        {
            ct.ThrowIfCancellationRequested();

            var businessRecipients = businessGroup.ToList();
            var firstRecipient = businessRecipients[0];

            var summary = await BuildSummaryAsync(
                db,
                firstRecipient.BusinessId,
                localDate,
                ct);

            foreach (var recipient in businessRecipients)
            {
                ct.ThrowIfCancellationRequested();

                DailyDigestDelivery? delivery = null;

                try
                {
                    delivery = await TryClaimDeliveryAsync(
                        db,
                        recipient,
                        localDate,
                        deliverySlot,
                        ct);

                    if (delivery is null)
                        continue;

                    var subject =
                        $"Your LManage {deliverySlot} Financial Summary - {localDate:dd MMM yyyy}";

                    var body = BuildEmailBody(
                        recipient,
                        summary,
                        localDate,
                        deliverySlot);

                    await emailSender.SendAsync(
                        recipient.Email,
                        subject,
                        body,
                        ct);

                    delivery.SentAtUtc = DateTime.UtcNow;
                    delivery.LastError = null;

                    await db.SaveChangesAsync(ct);

                    logger.LogInformation(
                        "{DeliverySlot} financial digest sent to user {UserId} for {LocalDate}.",
                        deliverySlot,
                        recipient.UserId,
                        localDate);
                }
                catch (OperationCanceledException)
                    when (ct.IsCancellationRequested)
                {
                    throw;
                }
                catch (Exception exception)
                {
                    logger.LogError(
                        exception,
                        "Failed to send {DeliverySlot} financial digest to user {UserId}.",
                        deliverySlot,
                        recipient.UserId);

                    if (delivery is not null)
                    {
                        delivery.LastError =
                            exception.Message.Length > 2000
                                ? exception.Message[..2000]
                                : exception.Message;

                        try
                        {
                            await db.SaveChangesAsync(ct);
                        }
                        catch (Exception saveException)
                        {
                            logger.LogError(
                                saveException,
                                "Could not record digest failure for user {UserId}.",
                                recipient.UserId);
                        }
                    }
                }
            }
        }
    }

    private static async Task<DailyDigestDelivery?> TryClaimDeliveryAsync(
        LManageDbContext db,
        DigestRecipient recipient,
        DateOnly localDate,
        string deliverySlot,
        CancellationToken ct)
    {
        var delivery = await db.DailyDigestDeliveries
            .SingleOrDefaultAsync(
                x => x.UserId == recipient.UserId
                     && x.LocalDate == localDate
                     && x.DeliverySlot == deliverySlot,
                ct);

        var now = DateTime.UtcNow;

        if (delivery?.SentAtUtc is not null)
            return null;

        if (delivery is not null
            && delivery.LastAttemptAtUtc > now.Subtract(RetryInterval))
        {
            return null;
        }

        if (delivery is null)
        {
            delivery = new DailyDigestDelivery
            {
                BusinessId = recipient.BusinessId,
                UserId = recipient.UserId,
                LocalDate = localDate,
                DeliverySlot = deliverySlot,
                LastAttemptAtUtc = now
            };

            db.DailyDigestDeliveries.Add(delivery);
        }
        else
        {
            delivery.LastAttemptAtUtc = now;
            delivery.LastError = null;
        }

        await db.SaveChangesAsync(ct);

        return delivery;
    }

    private static async Task<FinancialSummary> BuildSummaryAsync(
        LManageDbContext db,
        Guid businessId,
        DateOnly localDate,
        CancellationToken ct)
    {
        var dayStartUtc = new DateTime(
            localDate.Year,
            localDate.Month,
            localDate.Day,
            0, 0, 0,
            DateTimeKind.Utc).AddHours(-1);

        var dayEndUtc = dayStartUtc.AddDays(1);

        var debts = await db.DebtTransactions
            .Where(x =>
                x.BusinessId == businessId
                && !x.IsReversed)
            .Include(x => x.Payments)
            .Include(x => x.Adjustments)
            .AsSplitQuery()
            .ToListAsync(ct);

        var activePlans = await db.RepaymentPlans
            .Where(x =>
                x.BusinessId == businessId
                && x.Status == RepaymentPlanStatus.Active)
            .Include(x => x.Installments)
                .ThenInclude(x => x.Payments)
            .AsSplitQuery()
            .ToListAsync(ct);

        var plansByDebt = activePlans
            .GroupBy(x => x.DebtTransactionId)
            .ToDictionary(x => x.Key, x => x.ToList());

        decimal totalReceivables = 0m;
        decimal totalPayables = 0m;

        decimal overdueReceivables = 0m;
        decimal overduePayables = 0m;

        decimal dueTodayReceivables = 0m;
        decimal dueTodayPayables = 0m;

        foreach (var debt in debts)
        {
            var outstanding = debt.Outstanding();

            if (outstanding <= 0m)
                continue;

            if (debt.Direction == DebtDirection.Receivable)
                totalReceivables += outstanding;
            else if (debt.Direction == DebtDirection.Payable)
                totalPayables += outstanding;

            decimal overdue;
            decimal dueToday;

            if (plansByDebt.TryGetValue(debt.Id, out var debtPlans))
            {
                var installments = debtPlans
                    .SelectMany(x => x.Installments)
                    .ToList();

                decimal InstallmentOutstanding(
                    RepaymentInstallment installment)
                {
                    var paid = installment.Payments
                        .Where(x => !x.IsReversed)
                        .Sum(x => x.Amount);

                    return Math.Max(
                        0m,
                        installment.Amount - paid);
                }

                var overdueScheduled = installments
                    .Where(x => x.DueDateUtc < dayStartUtc)
                    .Sum(InstallmentOutstanding);

                var dueTodayScheduled = installments
                    .Where(x =>
                        x.DueDateUtc >= dayStartUtc
                        && x.DueDateUtc < dayEndUtc)
                    .Sum(InstallmentOutstanding);

                overdue = Math.Min(
                    outstanding,
                    overdueScheduled);

                dueToday = Math.Min(
                    Math.Max(0m, outstanding - overdue),
                    dueTodayScheduled);
            }
            else
            {
                overdue = debt.DueDateUtc.HasValue
                          && debt.DueDateUtc.Value < dayStartUtc
                    ? outstanding
                    : 0m;

                dueToday = debt.DueDateUtc.HasValue
                           && debt.DueDateUtc.Value >= dayStartUtc
                           && debt.DueDateUtc.Value < dayEndUtc
                    ? outstanding
                    : 0m;
            }

            if (debt.Direction == DebtDirection.Receivable)
            {
                overdueReceivables += overdue;
                dueTodayReceivables += dueToday;
            }
            else if (debt.Direction == DebtDirection.Payable)
            {
                overduePayables += overdue;
                dueTodayPayables += dueToday;
            }
        }

        return new FinancialSummary(
            totalReceivables,
            totalPayables,
            overdueReceivables,
            overduePayables,
            dueTodayReceivables,
            dueTodayPayables);
    }

    private static string BuildEmailBody(
        DigestRecipient recipient,
        FinancialSummary summary,
        DateOnly localDate,
        string deliverySlot)
    {
        string Money(decimal amount) =>
            $"{amount.ToString("N2", CultureInfo.InvariantCulture)} {recipient.CurrencyCode}";

        return $"""
        Hello {recipient.FullName},

        Here is your {deliverySlot.ToLowerInvariant()} financial summary for {localDate:dddd, dd MMMM yyyy}.

        BUSINESS
        {recipient.BusinessName}

        OUTSTANDING DEBTS
        Money customers owe you: {Money(summary.TotalReceivables)}
        Money you owe suppliers: {Money(summary.TotalPayables)}

        DUE TODAY
        Expected from customers: {Money(summary.DueTodayReceivables)}
        Payments due to suppliers: {Money(summary.DueTodayPayables)}

        OVERDUE
        Customer debts overdue: {Money(summary.OverdueReceivables)}
        Supplier debts overdue: {Money(summary.OverduePayables)}

        Keep track of your business finances with LManage.

        This email was sent because daily financial summary emails are enabled
        in your LManage notification preferences.
        """;
    }

    private sealed record DigestRecipient(
        Guid UserId,
        Guid BusinessId,
        string Email,
        string FullName,
        string BusinessName,
        string CurrencyCode);

    private sealed record FinancialSummary(
        decimal TotalReceivables,
        decimal TotalPayables,
        decimal OverdueReceivables,
        decimal OverduePayables,
        decimal DueTodayReceivables,
        decimal DueTodayPayables);
}
