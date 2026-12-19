using LManage.Application.Abstractions;
using LManage.Infrastructure.Auth;
using LManage.Infrastructure.Persistence;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using LManage.Application.Features.AiAdvisor.Providers;
using LManage.Application.Features.AiAdvisor.Tools;
using LManage.Infrastructure.AI;

namespace LManage.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var connectionString =
            configuration.GetConnectionString("DefaultConnection");

        if (string.IsNullOrWhiteSpace(connectionString))
        {
            throw new InvalidOperationException(
                "ConnectionStrings:DefaultConnection is required.");
        }

        services.AddDbContext<LManageDbContext>(
            options => options.UseSqlServer(connectionString));

        services.AddScoped<IAppDbContext>(
            provider => provider.GetRequiredService<LManageDbContext>());

        services.AddDataProtection().SetApplicationName("LManage");

        services.AddHttpContextAccessor();

        services.AddScoped<ICurrentBusiness, CurrentBusiness>();

        // JWT configuration.
        services.Configure<JwtOptions>(
            configuration.GetSection(JwtOptions.SectionName));

        services.AddSingleton<
            IValidateOptions<JwtOptions>,
            JwtOptionsValidator>();

        // SMTP configuration.
        services.Configure<SmtpEmailOptions>(
            configuration.GetSection(SmtpEmailOptions.SectionName));

        services.AddTransient<IEmailSender, SmtpEmailSender>();

        // ASP.NET Core Identity.
        services.AddIdentityCore<ApplicationUser>(options =>
        {
            options.User.RequireUniqueEmail = true;

            options.Password.RequiredLength = 10;
            options.Password.RequireDigit = true;
            options.Password.RequireLowercase = true;
            options.Password.RequireUppercase = true;
            options.Password.RequireNonAlphanumeric = false;

            options.Lockout.MaxFailedAccessAttempts = 5;

            options.Lockout.DefaultLockoutTimeSpan =
                TimeSpan.FromMinutes(10);
        })
        .AddEntityFrameworkStores<LManageDbContext>()
        .AddDefaultTokenProviders();

        // Authentication service.
        services.AddScoped<IAuthService, AuthService>();

        services.Configure<GroqOptions>(
        configuration.GetSection(GroqOptions.SectionName));


        services.AddHttpClient<IGroqChatClient, GroqChatClient>();

        services.AddScoped<
            IAiAdvisorToolDataSource,
            EfAiAdvisorToolDataSource>();

        services.AddScoped<
            ICounterpartySelectionTokenService,
            DataProtectionCounterpartySelectionTokenService>();

        return services;
    }
}

internal sealed class JwtOptionsValidator
    : IValidateOptions<JwtOptions>
{
    public ValidateOptionsResult Validate(
        string? name,
        JwtOptions options)
    {
        if (string.IsNullOrWhiteSpace(options.Issuer)
            || string.IsNullOrWhiteSpace(options.Audience))
        {
            return ValidateOptionsResult.Fail(
                "Jwt:Issuer and Jwt:Audience are required.");
        }

        if (string.IsNullOrWhiteSpace(options.Secret)
            || System.Text.Encoding.UTF8.GetByteCount(
                options.Secret) < 32)
        {
            return ValidateOptionsResult.Fail(
                "Jwt:Secret must contain at least 32 bytes. "
                + "Set a private secret outside source control.");
        }

        if (options.AccessTokenMinutes is < 1 or > 60
            || options.RefreshTokenDays is < 1 or > 90)
        {
            return ValidateOptionsResult.Fail(
                "JWT access/refresh lifetimes are outside "
                + "the allowed range.");
        }

        return ValidateOptionsResult.Success;
    }
}