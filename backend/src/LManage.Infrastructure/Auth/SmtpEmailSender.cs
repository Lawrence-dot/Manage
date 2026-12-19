using System.Net;
using System.Net.Mail;
using System.Text;
using LManage.Application.Abstractions;
using Microsoft.Extensions.Options;

namespace LManage.Infrastructure.Auth;

public sealed class SmtpEmailSender(
    IOptions<SmtpEmailOptions> options) : IEmailSender
{
    private readonly SmtpEmailOptions _options = options.Value;

    public async Task SendAsync(
        string recipient,
        string subject,
        string body,
        CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();

        if (string.IsNullOrWhiteSpace(_options.Host)
            || string.IsNullOrWhiteSpace(_options.FromAddress)
            || _options.Port is < 1 or > 65535)
        {
            throw new InvalidOperationException(
                "SMTP email settings are incomplete.");
        }

        using var message = new MailMessage
        {
            From = new MailAddress(
                _options.FromAddress,
                _options.FromName),

            Subject = subject,
            Body = body,
            IsBodyHtml = false,
            BodyEncoding = Encoding.UTF8,
            SubjectEncoding = Encoding.UTF8
        };

        message.To.Add(new MailAddress(recipient));

        using var client = new SmtpClient(
            _options.Host,
            _options.Port)
        {
            EnableSsl = _options.EnableSsl,
            UseDefaultCredentials = false,

            Timeout = Math.Clamp(
                _options.TimeoutSeconds,
                5,
                120) * 1000
        };

        if (!string.IsNullOrWhiteSpace(_options.UserName))
        {
            client.Credentials = new NetworkCredential(
                _options.UserName,
                _options.Password ?? string.Empty);
        }

        await client.SendMailAsync(
            message,
            cancellationToken);
    }
}