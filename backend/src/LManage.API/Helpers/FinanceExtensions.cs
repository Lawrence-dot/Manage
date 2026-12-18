using LManage.Domain.Entities;
using LManage.Domain.Enums;

namespace LManage.API.Helpers;

public static class FinanceExtensions
{
    public static decimal AdjustedPrincipal(this DebtTransaction debt) =>
        debt.Amount
        + debt.Adjustments.Where(x => !x.IsReversed && x.Direction == AdjustmentDirection.IncreasePrincipal).Sum(x => x.Amount)
        - debt.Adjustments.Where(x => !x.IsReversed && x.Direction == AdjustmentDirection.DecreasePrincipal).Sum(x => x.Amount);

    public static decimal PaidAmount(this DebtTransaction debt) =>
        debt.Payments.Where(x => !x.IsReversed).Sum(x => x.Amount);

    public static decimal Outstanding(this DebtTransaction debt) =>
        debt.IsReversed ? 0m : Math.Max(0m, debt.AdjustedPrincipal() - debt.PaidAmount());

    public static string PaymentStatus(this DebtTransaction debt)
    {
        if (debt.IsReversed) return "Reversed";
        var balance = debt.Outstanding();
        if (balance <= 0m) return "Paid";
        if (debt.PaidAmount() > 0m) return "PartiallyPaid";
        return debt.DueDateUtc.HasValue && debt.DueDateUtc.Value < DateTime.UtcNow ? "Overdue" : "Open";
    }
}
