
using System.Data;
using LManage.Application.Abstractions;
using LManage.Domain.Entities;
using LManage.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace LManage.Application.Features.AiAdvisor.Drafts;

public interface IAiTransactionDraftService
{
    Task<AiTransactionDraftBatchResponse> CreateAsync(
        Guid conversationId,
        IReadOnlyCollection<CreateAiTransactionDraftItemRequest> items,
        CancellationToken cancellationToken = default);

    Task<AiTransactionDraftBatchResponse?> GetAsync(
        Guid batchId,
        CancellationToken cancellationToken = default);

    Task<AiTransactionDraftBatchResponse> ConfirmAsync(
        Guid batchId,
        CancellationToken cancellationToken = default);

    Task<AiTransactionDraftBatchResponse> CancelAsync(
        Guid batchId,
        CancellationToken cancellationToken = default);
}

public sealed record CreateAiTransactionDraftItemRequest(
    DebtDirection Direction,
    Guid? CustomerId,
    Guid? SupplierId,
    decimal Amount,
    string Description,
    DateTime? TransactionDateUtc = null,
    DateTime? DueDateUtc = null);

public sealed record AiTransactionDraftBatchResponse(
    Guid Id,
    Guid ConversationId,
    string Status,
    DateTime ExpiresAtUtc,
    IReadOnlyCollection<AiTransactionDraftItemResponse> Items);

public sealed record AiTransactionDraftItemResponse(
    Guid Id,
    Guid? DebtTransactionId,
    string Direction,
    string CounterpartyName,
    string? CounterpartyPhoneNumber,
    decimal Amount,
    string Description,
    DateTime TransactionDateUtc,
    DateTime? DueDateUtc);

public sealed class AiTransactionDraftService(
    IAppDbContext db,
    ICurrentBusiness currentBusiness) : IAiTransactionDraftService
{
    private const int MaximumBatchItems = 20;
    private const int DraftExpiryMinutes = 10;

    public async Task<AiTransactionDraftBatchResponse> CreateAsync(
        Guid conversationId,
        IReadOnlyCollection<CreateAiTransactionDraftItemRequest> items,
        CancellationToken cancellationToken = default)
    {
        if (items.Count == 0 || items.Count > MaximumBatchItems)
        {
            throw new ArgumentException(
                $"A batch must contain between 1 and {MaximumBatchItems} transactions.");
        }

        var conversationExists = await db.AiConversations.AnyAsync(
            x => x.Id == conversationId
                 && x.BusinessId == currentBusiness.BusinessId
                 && x.UserId == currentBusiness.UserId,
            cancellationToken);

        if (!conversationExists)
        {
            throw new InvalidOperationException(
                "The conversation was not found.");
        }

        var customerIds = items
            .Where(x => x.CustomerId.HasValue)
            .Select(x => x.CustomerId!.Value)
            .Distinct()
            .ToList();

        var supplierIds = items
            .Where(x => x.SupplierId.HasValue)
            .Select(x => x.SupplierId!.Value)
            .Distinct()
            .ToList();

        var customers = await db.Customers
            .Where(x => x.BusinessId == currentBusiness.BusinessId
                        && customerIds.Contains(x.Id))
            .ToDictionaryAsync(x => x.Id, cancellationToken);

        var suppliers = await db.Suppliers
            .Where(x => x.BusinessId == currentBusiness.BusinessId
                        && supplierIds.Contains(x.Id))
            .ToDictionaryAsync(x => x.Id, cancellationToken);

        if (customers.Count != customerIds.Count)
        {
            throw new InvalidOperationException(
                "One or more customers could not be found in this business.");
        }

        if (suppliers.Count != supplierIds.Count)
        {
            throw new InvalidOperationException(
                "One or more suppliers could not be found in this business.");
        }

        var now = DateTime.UtcNow;

        var batch = new AiTransactionBatch
        {
            BusinessId = currentBusiness.BusinessId,
            UserId = currentBusiness.UserId,
            ConversationId = conversationId,
            Status = AiTransactionBatchStatus.PendingConfirmation,
            ExpiresAtUtc = now.AddMinutes(DraftExpiryMinutes)
        };

        foreach (var request in items)
        {
            ValidateItem(request);

            string counterpartyName;

            if (request.Direction == DebtDirection.Receivable)
            {
                var customer = customers[request.CustomerId!.Value];
                if (string.IsNullOrWhiteSpace(customer.PhoneNumber))
                {
                    throw new InvalidOperationException(
                        $"Customer '{customer.Name}' must have a phone number before credit can be recorded through the AI Advisor.");
                }

                counterpartyName = customer.Name;
            }
            else
            {
                counterpartyName = suppliers[request.SupplierId!.Value].Name;
            }

            batch.Items.Add(new AiTransactionDraftItem
            {
                BusinessId = currentBusiness.BusinessId,
                Direction = request.Direction,
                CustomerId = request.CustomerId,
                SupplierId = request.SupplierId,
                CounterpartyNameSnapshot = counterpartyName,
                Customer = request.CustomerId.HasValue ? customers[request.CustomerId.Value] : null,
                Supplier = request.SupplierId.HasValue ? suppliers[request.SupplierId.Value] : null,
                Amount = request.Amount,
                Description = request.Description.Trim(),
                TransactionDateUtc = ToUtc(
                    request.TransactionDateUtc ?? now),
                DueDateUtc = request.DueDateUtc.HasValue
                    ? ToUtc(request.DueDateUtc.Value)
                    : null
            });
        }

        db.AiTransactionBatches.Add(batch);
        await db.SaveChangesAsync(cancellationToken);

        return Map(batch);
    }

    public async Task<AiTransactionDraftBatchResponse?> GetAsync(
        Guid batchId,
        CancellationToken cancellationToken = default)
    {
        var batch = await GetOwnedBatchQuery()
            .FirstOrDefaultAsync(x => x.Id == batchId, cancellationToken);

        return batch is null ? null : Map(batch);
    }

    public async Task<AiTransactionDraftBatchResponse> ConfirmAsync(
        Guid batchId,
        CancellationToken cancellationToken = default)
    {
        await using var transaction =
            await db.Database.BeginTransactionAsync(
                IsolationLevel.Serializable,
                cancellationToken);

        var batch = await GetOwnedBatchQuery()
            .FirstOrDefaultAsync(x => x.Id == batchId, cancellationToken);

        if (batch is null)
        {
            throw new InvalidOperationException(
                "The transaction draft was not found.");
        }

        // Makes repeated confirmation safe.
        if (batch.Status == AiTransactionBatchStatus.Confirmed)
        {
            await transaction.CommitAsync(cancellationToken);
            return Map(batch);
        }

        if (batch.Status != AiTransactionBatchStatus.PendingConfirmation)
        {
            throw new InvalidOperationException(
                "This transaction draft can no longer be confirmed.");
        }

        if (batch.ExpiresAtUtc <= DateTime.UtcNow)
        {
            batch.Status = AiTransactionBatchStatus.Expired;
            batch.UpdatedAtUtc = DateTime.UtcNow;

            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            return Map(batch);
        }

        if (batch.Items.Count == 0)
        {
            throw new InvalidOperationException(
                "This transaction draft contains no transactions.");
        }

        var now = DateTime.UtcNow;

        foreach (var item in batch.Items)
        {
            var debt = new DebtTransaction
            {
                BusinessId = currentBusiness.BusinessId,
                Direction = item.Direction,
                CustomerId = item.CustomerId,
                SupplierId = item.SupplierId,
                CounterpartyNameSnapshot = item.CounterpartyNameSnapshot,
                Amount = item.Amount,
                Description = item.Description,
                TransactionDateUtc = item.TransactionDateUtc,
                DueDateUtc = item.DueDateUtc
            };

            item.DebtTransactionId = debt.Id;
            item.UpdatedAtUtc = now;

            db.DebtTransactions.Add(debt);
        }

        batch.Status = AiTransactionBatchStatus.Confirmed;
        batch.ConfirmedAtUtc = now;
        batch.ConfirmedByUserId = currentBusiness.UserId;
        batch.UpdatedAtUtc = now;

        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return Map(batch);
    }

    public async Task<AiTransactionDraftBatchResponse> CancelAsync(
        Guid batchId,
        CancellationToken cancellationToken = default)
    {
        var batch = await GetOwnedBatchQuery()
            .FirstOrDefaultAsync(x => x.Id == batchId, cancellationToken);

        if (batch is null)
        {
            throw new InvalidOperationException(
                "The transaction draft was not found.");
        }

        if (batch.Status != AiTransactionBatchStatus.PendingConfirmation)
        {
            throw new InvalidOperationException(
                "Only pending transaction drafts can be cancelled.");
        }

        batch.Status = AiTransactionBatchStatus.Cancelled;
        batch.CancelledAtUtc = DateTime.UtcNow;
        batch.UpdatedAtUtc = DateTime.UtcNow;

        await db.SaveChangesAsync(cancellationToken);

        return Map(batch);
    }

    private IQueryable<AiTransactionBatch> GetOwnedBatchQuery()
    {
        return db.AiTransactionBatches
            .Include(x => x.Items)
                .ThenInclude(x => x.Customer)
            .Include(x => x.Items)
                .ThenInclude(x => x.Supplier)
            .Where(x =>
                x.BusinessId == currentBusiness.BusinessId
                && x.UserId == currentBusiness.UserId);
    }

    private static void ValidateItem(
        CreateAiTransactionDraftItemRequest request)
    {
        if (request.Amount <= 0 || request.Amount != decimal.Round(request.Amount, 2))
        {
            throw new ArgumentException(
                "Transaction amounts must be positive and have at most two decimal places.");
        }

        if (string.IsNullOrWhiteSpace(request.Description)
            || request.Description.Trim().Length > 250)
        {
            throw new ArgumentException(
                "Transaction descriptions are required and cannot exceed 250 characters.");
        }

        if (request.Direction == DebtDirection.Receivable)
        {
            if (!request.CustomerId.HasValue || request.SupplierId.HasValue)
            {
                throw new ArgumentException(
                    "A receivable transaction must have a customer only.");
            }
        }
        else if (request.Direction == DebtDirection.Payable)
        {
            if (!request.SupplierId.HasValue || request.CustomerId.HasValue)
            {
                throw new ArgumentException(
                    "A payable transaction must have a supplier only.");
            }
        }
        else
        {
            throw new ArgumentException("Invalid debt direction.");
        }

        if (request.DueDateUtc.HasValue
            && request.TransactionDateUtc.HasValue
            && request.DueDateUtc.Value.Date < request.TransactionDateUtc.Value.Date)
        {
            throw new ArgumentException(
                "The due date cannot be earlier than the transaction date.");
        }
    }

    private static DateTime ToUtc(DateTime value)
    {
        return value.Kind switch
        {
            DateTimeKind.Utc => value,
            DateTimeKind.Local => value.ToUniversalTime(),
            _ => DateTime.SpecifyKind(value, DateTimeKind.Utc)
        };
    }

    private static AiTransactionDraftBatchResponse Map(
        AiTransactionBatch batch)
    {
        return new AiTransactionDraftBatchResponse(
            batch.Id,
            batch.ConversationId,
            batch.Status.ToString(),
            batch.ExpiresAtUtc,
            batch.Items
                .OrderBy(x => x.CreatedAtUtc)
                .Select(x => new AiTransactionDraftItemResponse(
                    x.Id,
                    x.DebtTransactionId,
                    x.Direction.ToString(),
                    x.CounterpartyNameSnapshot,
                    x.Customer?.PhoneNumber ?? x.Supplier?.PhoneNumber,
                    x.Amount,
                    x.Description,
                    x.TransactionDateUtc,
                    x.DueDateUtc))
                .ToList());
    }
}
