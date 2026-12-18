using LManage.Domain.Common;

namespace LManage.Domain.Entities;

public sealed class Business : Entity
{
    public string Name { get; set; } = string.Empty;
    public string CurrencyCode { get; set; } = "NGN";
    public string? PhoneNumber { get; set; }
    public string? Address { get; set; }
}
