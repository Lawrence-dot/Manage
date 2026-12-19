namespace LManage.Infrastructure.Auth;

public sealed class SmtpEmailOptions
{
    public const string SectionName = "Email:Smtp";

    public string Host { get; set; } = string.Empty;

    public int Port { get; set; } = 587;

    public string? UserName { get; set; }

    public string? Password { get; set; }

    public string FromAddress { get; set; } = string.Empty;

    public string FromName { get; set; } = "LManage";

    public bool EnableSsl { get; set; } = true;

    public int TimeoutSeconds { get; set; } = 20;
}