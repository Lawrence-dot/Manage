using LManage.Domain.Common;
using LManage.Domain.Enums;

namespace LManage.Domain.Entities;

public sealed class Supplier : Entity
{
    public Guid BusinessId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? PhoneNumber { get; set; }
    public string? Notes { get; set; }
    public ProfileType ProfileType { get; set; } = ProfileType.Permanent;

    public Business? Business { get; set; }
    public ICollection<DebtTransaction> DebtTransactions { get; set; } = new List<DebtTransaction>();
}
