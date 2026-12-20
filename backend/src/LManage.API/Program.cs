
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using LManage.Infrastructure;
using LManage.Infrastructure.Auth;
using LManage.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using LManage.Application.Features.AiAdvisor.Tools;
using LManage.Application.Features.AiAdvisor.Drafts;
using LManage.API.Services;

var builder = WebApplication.CreateBuilder(args);

// Controllers and JSON configuration.
builder.Services.AddControllers()
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.Converters.Add(
            new JsonStringEnumConverter(JsonNamingPolicy.CamelCase));
    });

builder.Services.AddEndpointsApiExplorer();

// Swagger.
builder.Services.AddSwaggerGen(options =>
{
    options.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "LManage API",
        Version = "v1"
    });

    options.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "Bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Description = "Enter the short-lived access token."
    });

    options.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        {
            new OpenApiSecurityScheme
            {
                Reference = new OpenApiReference
                {
                    Type = ReferenceType.SecurityScheme,
                    Id = "Bearer"
                }
            },
            Array.Empty<string>()
        }
    });
});

builder.Services.AddProblemDetails();

// Infrastructure and database.
builder.Services.AddInfrastructure(builder.Configuration);
builder.Services.AddScoped<AiAdvisorToolExecutor>();
builder.Services.AddScoped<IAiTransactionDraftService, AiTransactionDraftService>();
builder.Services.AddHostedService<DailyFinancialDigestService>();

// JWT configuration.
var jwt = builder.Configuration
    .GetSection(JwtOptions.SectionName)
    .Get<JwtOptions>()
    ?? throw new InvalidOperationException(
        "JWT configuration is missing.");

if (string.IsNullOrWhiteSpace(jwt.Secret) ||
    Encoding.UTF8.GetByteCount(jwt.Secret) < 32)
{
    throw new InvalidOperationException(
        "Jwt:Secret must contain at least 32 bytes. Configure a private development/production secret.");
}

// Authentication.
builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwt.Issuer,

            ValidateAudience = true,
            ValidAudience = jwt.Audience,

            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(
                Encoding.UTF8.GetBytes(jwt.Secret)),

            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromSeconds(30),

            NameClaimType = System.Security.Claims.ClaimTypes.Name
        };
    });

builder.Services.AddAuthorization();

// CORS.
var allowedOrigins = new[]
{
    "http://localhost:5173",
    "https://manage-five-swart.vercel.app"
};

builder.Services.AddCors(options =>
{
    options.AddPolicy("Frontend", policy =>
    {
        policy
            .WithOrigins(allowedOrigins)
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials();
    });
});

var app = builder.Build();

// Exception handling.
app.UseExceptionHandler();

// Swagger.
app.UseSwagger();
app.UseSwaggerUI();

// HTTPS.
if (!app.Environment.IsDevelopment())
{
    app.UseHttpsRedirection();
}

// Middleware order.
app.UseRouting();

app.UseCors("Frontend");

app.UseAuthentication();

app.UseAuthorization();

// Controllers.
app.MapControllers();

// Root endpoint.
app.MapGet("/", () => Results.Ok(new
{
    application = "LManage API",
    status = "running",
    documentation = app.Environment.IsDevelopment()
        ? "/swagger"
        : null,
    health = "/health"
})).AllowAnonymous();

// Liveness check.
app.MapGet("/health", () => Results.Ok(new
{
    status = "live",
    service = "LManage.API"
})).AllowAnonymous();

// Readiness check.
app.MapGet("/health/ready", async (
    LManageDbContext db,
    CancellationToken ct) =>
{
    try
    {
        var canConnect = await db.Database.CanConnectAsync(ct);

        if (!canConnect)
        {
            return Results.Problem(
                statusCode: StatusCodes.Status503ServiceUnavailable,
                title: "Database unavailable",
                detail: "The API cannot connect to the configured SQL Server database.");
        }

        return Results.Ok(new
        {
            status = "ready",
            database = "reachable"
        });
    }
    catch (OperationCanceledException) when (ct.IsCancellationRequested)
    {
        throw;
    }
    catch
    {
        return Results.Problem(
            statusCode: StatusCodes.Status503ServiceUnavailable,
            title: "Database unavailable",
            detail: "The API cannot connect to the configured SQL Server database.");
    }
}).AllowAnonymous();

app.Run();
