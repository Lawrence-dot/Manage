
namespace LManage.Application.Features.AiAdvisor.Tools;

public interface IAiAdvisorToolDataSource
{
    Task<object?> GetFinancialSummaryAsync(
        Guid businessId,
        DateOnly? fromDate,
        DateOnly? toDate,
        CancellationToken cancellationToken);

    Task<object?> GetTopDebtorsAsync(
        Guid businessId,
        int take,
        CancellationToken cancellationToken);

    Task<object?> GetOverdueDebtsAsync(
        Guid businessId,
        int take,
        CancellationToken cancellationToken);

    Task<object?> GetCustomerDebtDetailsAsync(
        Guid businessId,
        string customerName,
        string? phoneNumber,
        CancellationToken cancellationToken);

    Task<object?> GetCashFlowSummaryAsync(
        Guid businessId,
        DateOnly? fromDate,
        DateOnly? toDate,
        CancellationToken cancellationToken);

    Task<object?> GetCustomerCreditProfileAsync(
        Guid businessId,
        string customerName,
        string? phoneNumber,
        CancellationToken cancellationToken);
}
