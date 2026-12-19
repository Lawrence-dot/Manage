using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using LManage.Application.Abstractions;
using LManage.Application.Contracts;
using LManage.Domain.Entities;
using LManage.Infrastructure.Persistence;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace LManage.Infrastructure.Auth;

public sealed class AuthService(
    LManageDbContext db,
    UserManager<ApplicationUser> userManager,
    IEmailSender emailSender,
    IOptions<JwtOptions> jwtOptions,
    ILogger<AuthService> logger) : IAuthService
{
    private static readonly TimeSpan VerificationCodeLifetime =
        TimeSpan.FromMinutes(10);

    private static readonly TimeSpan RegistrationCodeLifetime =
        TimeSpan.FromMinutes(15);

    private static readonly TimeSpan CodeResendCooldown =
        TimeSpan.FromSeconds(60);

    private const int MaximumCodeAttempts = 5;

    private readonly JwtOptions _jwt = jwtOptions.Value;

    // STEP 1: Request the first email verification code.

    public async Task<RegistrationFlowResult> RequestEmailVerificationAsync(
        RequestEmailVerificationRequest request,
        CancellationToken cancellationToken)
    {
        var email = request.Email.Trim();
        var normalizedEmail = NormalizeEmail(email);

        const string genericMessage =
            "If this email address can be used, a verification code has been sent.";

        // Prevent account enumeration.
        var existingUser = await userManager.FindByEmailAsync(email);

        if (existingUser is not null)
        {
            return RegistrationFlowResult.Success(
                genericMessage,
                (int)CodeResendCooldown.TotalSeconds);
        }

        var now = DateTime.UtcNow;

        var challenge = await db.RegistrationChallenges
            .SingleOrDefaultAsync(
                x => x.NormalizedEmail == normalizedEmail,
                cancellationToken);

        // Enforce verification-code resend cooldown.
        if (challenge?.VerificationCodeSentAtUtc is { } lastSentAt)
        {
            var remaining = GetRemainingCooldown(lastSentAt, now);

            if (remaining > 0)
            {
                return RegistrationFlowResult.Success(
                    genericMessage,
                    remaining);
            }
        }

        var code = GenerateCode();

        if (challenge is null)
        {
            challenge = new RegistrationChallenge
            {
                Email = email,
                NormalizedEmail = normalizedEmail
            };

            db.RegistrationChallenges.Add(challenge);
        }

        challenge.Email = email;

        challenge.VerificationCodeHash =
            HashCode("email-verification", normalizedEmail, code);

        challenge.VerificationCodeExpiresAtUtc =
            now.Add(VerificationCodeLifetime);

        challenge.VerificationAttempts = 0;

        // A new verification request restarts the registration flow.
        challenge.EmailVerifiedAtUtc = null;

        challenge.RegistrationCodeHash = null;
        challenge.RegistrationCodeExpiresAtUtc = null;
        challenge.RegistrationAttempts = 0;
        challenge.RegistrationCodeSentAtUtc = null;
        challenge.ConsumedAtUtc = null;

        challenge.VerificationCodeSentAtUtc = now;
        challenge.UpdatedAtUtc = now;

        await db.SaveChangesAsync(cancellationToken);

        try
        {
            var body =
                $"Your LManage email verification code is {code}."
                + "\n\n"
                + "Enter this six-digit code in LManage to confirm "
                + "your email address."
                + "\n\n"
                + "The code expires in 10 minutes."
                + "\n\n"
                + "If you did not request this code, you can ignore this email.";

            await emailSender.SendAsync(
                email,
                "Verify your LManage email address",
                body,
                cancellationToken);
        }
        catch (OperationCanceledException)
            when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception exception)
        {
            logger.LogError(
                exception,
                "Failed to send email verification code.");

            // Invalidate the undelivered code.
            challenge.VerificationCodeHash = null;
            challenge.VerificationCodeExpiresAtUtc = null;

            // Keep the timestamp to enforce the resend cooldown.
            challenge.UpdatedAtUtc = DateTime.UtcNow;

            await db.SaveChangesAsync(cancellationToken);

            // Keep a generic response to avoid email enumeration.
            return RegistrationFlowResult.Success(
                genericMessage,
                (int)CodeResendCooldown.TotalSeconds);
        }

        return RegistrationFlowResult.Success(
            genericMessage,
            (int)CodeResendCooldown.TotalSeconds);
    }

    // STEP 2: Verify the email and send the registration code.

    public async Task<RegistrationFlowResult> ConfirmEmailVerificationAsync(
        ConfirmEmailVerificationRequest request,
        CancellationToken cancellationToken)
    {
        var normalizedEmail = NormalizeEmail(request.Email);
        var now = DateTime.UtcNow;

        var challenge = await db.RegistrationChallenges
            .SingleOrDefaultAsync(
                x => x.NormalizedEmail == normalizedEmail,
                cancellationToken);

        if (challenge is null
            || challenge.ConsumedAtUtc is not null
            || string.IsNullOrWhiteSpace(challenge.VerificationCodeHash)
            || challenge.VerificationCodeExpiresAtUtc is null
            || challenge.VerificationCodeExpiresAtUtc <= now
            || challenge.VerificationAttempts >= MaximumCodeAttempts)
        {
            return RegistrationFlowResult.Failure(
                "The verification code is invalid or expired. "
                + "Request a new code and try again.");
        }

        // Verify the first code.
        if (!CodeMatches(
            "email-verification",
            normalizedEmail,
            request.VerificationCode,
            challenge.VerificationCodeHash))
        {
            challenge.VerificationAttempts++;
            challenge.UpdatedAtUtc = now;

            await db.SaveChangesAsync(cancellationToken);

            return RegistrationFlowResult.Failure(
                "The verification code is invalid or expired. "
                + "Request a new code and try again.");
        }

        challenge.EmailVerifiedAtUtc ??= now;

        // If the registration code was recently sent, do not resend it.
        if (challenge.RegistrationCodeSentAtUtc is { } lastSentAt)
        {
            var remaining = GetRemainingCooldown(lastSentAt, now);

            if (remaining > 0)
            {
                return RegistrationFlowResult.Success(
                    "Your email is confirmed. A registration code "
                    + "has already been sent.",
                    remaining);
            }
        }

        // Generate a DIFFERENT code for account registration.
        var registrationCode = GenerateCode();

        challenge.RegistrationCodeHash =
            HashCode("registration", normalizedEmail, registrationCode);

        challenge.RegistrationCodeExpiresAtUtc =
            now.Add(RegistrationCodeLifetime);

        challenge.RegistrationAttempts = 0;
        challenge.RegistrationCodeSentAtUtc = now;
        challenge.UpdatedAtUtc = now;

        await db.SaveChangesAsync(cancellationToken);

        try
        {
            var body =
                $"Your LManage registration code is {registrationCode}."
                + "\n\n"
                + "Enter this six-digit registration code in LManage "
                + "to complete your account setup."
                + "\n\n"
                + "The code expires in 15 minutes."
                + "\n\n"
                + "If you did not request this code, you can ignore this email.";

            await emailSender.SendAsync(
                request.Email.Trim(),
                "Complete your LManage registration",
                body,
                cancellationToken);
        }
        catch (OperationCanceledException)
            when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception exception)
        {
            logger.LogError(
                exception,
                "Failed to send registration code.");

            challenge.RegistrationCodeHash = null;
            challenge.RegistrationCodeExpiresAtUtc = null;
            challenge.RegistrationCodeSentAtUtc = null;
            challenge.UpdatedAtUtc = DateTime.UtcNow;
            await db.SaveChangesAsync(cancellationToken);

            return RegistrationFlowResult.Failure(
                "Your email was confirmed, but we could not send "
                + "your registration code. Please retry after the "
                + "resend cooldown.",
                StatusCodes.Status503ServiceUnavailable);
        }

        return RegistrationFlowResult.Success(
            "Your email is confirmed. A registration code "
            + "has been sent to your email address.",
            (int)CodeResendCooldown.TotalSeconds);
    }

    // STEP 3: Complete registration using the second code.

    public async Task<AuthOperationResult> RegisterAsync(
        RegisterRequest request,
        CancellationToken cancellationToken)
    {
        // Server-side password confirmation.
        if (!string.Equals(
            request.Password,
            request.ConfirmPassword,
            StringComparison.Ordinal))
        {
            return AuthOperationResult.Failure(
                "Password and confirm password must match.");
        }

        var email = request.Email.Trim();
        var normalizedEmail = NormalizeEmail(email);
        var now = DateTime.UtcNow;

        var challenge = await db.RegistrationChallenges
            .SingleOrDefaultAsync(
                x => x.NormalizedEmail == normalizedEmail,
                cancellationToken);

        if (challenge is null
            || challenge.EmailVerifiedAtUtc is null
            || challenge.ConsumedAtUtc is not null
            || string.IsNullOrWhiteSpace(challenge.RegistrationCodeHash)
            || challenge.RegistrationCodeExpiresAtUtc is null
            || challenge.RegistrationCodeExpiresAtUtc <= now
            || challenge.RegistrationAttempts >= MaximumCodeAttempts)
        {
            return AuthOperationResult.Failure(
                "The registration code is invalid or expired. "
                + "Verify your email and request a new code.");
        }

        // Validate the second code.
        if (!CodeMatches(
            "registration",
            normalizedEmail,
            request.RegistrationCode,
            challenge.RegistrationCodeHash))
        {
            challenge.RegistrationAttempts++;
            challenge.UpdatedAtUtc = now;

            await db.SaveChangesAsync(cancellationToken);

            return AuthOperationResult.Failure(
                "The registration code is invalid or expired.");
        }

        // Protect against duplicate account creation.
        if (await userManager.FindByEmailAsync(email) is not null)
        {
            return AuthOperationResult.Failure(
                "An account with this email already exists.");
        }

        // Business and user must be created together.
        await using var transaction =
            await db.Database.BeginTransactionAsync(cancellationToken);

        var business = new Business
        {
            Name = request.BusinessName.Trim(),
            PhoneNumber = request.PhoneNumber?.Trim()
        };

        db.Businesses.Add(business);

        await db.SaveChangesAsync(cancellationToken);

        var user = new ApplicationUser
        {
            Id = Guid.NewGuid(),
            UserName = email,
            Email = email,
            PhoneNumber = request.PhoneNumber?.Trim(),
            FullName = request.FullName.Trim(),

            BusinessId = business.Id,

            PreferredLanguage =
                string.IsNullOrWhiteSpace(request.PreferredLanguage)
                    ? "en"
                    : request.PreferredLanguage.Trim().ToLowerInvariant(),

            CreatedAtUtc = now,
            LastLoginAtUtc = now,
            IsActive = true,

            // Email ownership has been verified.
            EmailConfirmed = true
        };

        var creationResult =
            await userManager.CreateAsync(user, request.Password);

        if (!creationResult.Succeeded)
        {
            await transaction.RollbackAsync(cancellationToken);

            var error = string.Join(
                " ",
                creationResult.Errors.Select(x => x.Description));

            return AuthOperationResult.Failure(error);
        }

        // Consume the registration code only after account creation.
        challenge.ConsumedAtUtc = now;
        challenge.RegistrationCodeHash = null;
        challenge.RegistrationCodeExpiresAtUtc = null;
        challenge.UpdatedAtUtc = now;

        // Automatically sign in the newly registered user.
        var tokens = await CreateTokensAsync(
            user,
            business.Name,
            cancellationToken);

        await transaction.CommitAsync(cancellationToken);

        return AuthOperationResult.Success(tokens);
    }

    // EXISTING LOGIN FLOW - PRESERVED.

    public async Task<AuthOperationResult> LoginAsync(
        LoginRequest request,
        CancellationToken cancellationToken)
    {
        var user = await userManager.FindByEmailAsync(
            request.Email.Trim());

        if (user is null
            || !await userManager.CheckPasswordAsync(
                user,
                request.Password))
        {
            return AuthOperationResult.Failure(
                "The email or password is incorrect.");
        }

        if (!user.IsActive)
        {
            return AuthOperationResult.Failure(
                "This account is inactive. Contact support for assistance.");
        }

        user.LastLoginAtUtc = DateTime.UtcNow;

        var updateResult = await userManager.UpdateAsync(user);

        if (!updateResult.Succeeded)
        {
            return AuthOperationResult.Failure(
                "The account could not be updated. Please try again.");
        }

        var business = await db.Businesses
            .AsNoTracking()
            .SingleOrDefaultAsync(
                x => x.Id == user.BusinessId,
                cancellationToken);

        if (business is null)
        {
            return AuthOperationResult.Failure(
                "The business account could not be found.");
        }

        return AuthOperationResult.Success(
            await CreateTokensAsync(
                user,
                business.Name,
                cancellationToken));
    }

    // EXISTING REFRESH FLOW - PRESERVED.

    public async Task<AuthOperationResult> RefreshAsync(
        string? refreshToken,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(refreshToken))
        {
            return AuthOperationResult.Failure(
                "A refresh session is required. Please sign in again.");
        }

        var hash = HashToken(refreshToken);

        var stored = await db.RefreshTokens
            .SingleOrDefaultAsync(
                x => x.TokenHash == hash,
                cancellationToken);

        if (stored is null
            || stored.RevokedAtUtc is not null
            || stored.ExpiresAtUtc <= DateTime.UtcNow)
        {
            return AuthOperationResult.Failure(
                "The refresh session is invalid or expired. "
                + "Please sign in again.");
        }

        var user = await userManager.FindByIdAsync(
            stored.UserId.ToString());

        if (user is null)
        {
            return AuthOperationResult.Failure(
                "The account could not be found. Please sign in again.");
        }

        if (!user.IsActive)
        {
            return AuthOperationResult.Failure(
                "This account is inactive. Please contact support.");
        }

        var business = await db.Businesses
            .AsNoTracking()
            .SingleOrDefaultAsync(
                x => x.Id == user.BusinessId,
                cancellationToken);

        if (business is null)
        {
            return AuthOperationResult.Failure(
                "The business account could not be found.");
        }

        stored.RevokedAtUtc = DateTime.UtcNow;

        var tokens = await CreateTokensAsync(
            user,
            business.Name,
            cancellationToken);

        return AuthOperationResult.Success(tokens);
    }

    public async Task RevokeAsync(
        string? refreshToken,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(refreshToken))
            return;

        var hash = HashToken(refreshToken);

        var stored = await db.RefreshTokens
            .SingleOrDefaultAsync(
                x => x.TokenHash == hash,
                cancellationToken);

        if (stored is null || stored.RevokedAtUtc is not null)
            return;

        stored.RevokedAtUtc = DateTime.UtcNow;

        await db.SaveChangesAsync(cancellationToken);
    }

    // TOKEN GENERATION.

    private async Task<AuthTokenResult> CreateTokensAsync(
        ApplicationUser user,
        string businessName,
        CancellationToken cancellationToken)
    {
        var now = DateTime.UtcNow;

        var expires = now.AddMinutes(_jwt.AccessTokenMinutes);

        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),

            new(
                ClaimTypes.NameIdentifier,
                user.Id.ToString()),

            new(
                ClaimTypes.Name,
                user.FullName),

            new(
                ClaimTypes.Email,
                user.Email ?? string.Empty),

            new(
                "business_id",
                user.BusinessId.ToString()),

            new(
                JwtRegisteredClaimNames.Jti,
                Guid.NewGuid().ToString())
        };

        var key = new SymmetricSecurityKey(
            Encoding.UTF8.GetBytes(_jwt.Secret));

        var credentials = new SigningCredentials(
            key,
            SecurityAlgorithms.HmacSha256);

        var jwt = new JwtSecurityToken(
            _jwt.Issuer,
            _jwt.Audience,
            claims,
            notBefore: now,
            expires: expires,
            signingCredentials: credentials);

        var accessToken =
            new JwtSecurityTokenHandler().WriteToken(jwt);

        var rawRefreshToken = Convert.ToBase64String(
            RandomNumberGenerator.GetBytes(64));

        db.RefreshTokens.Add(new RefreshToken
        {
            UserId = user.Id,

            TokenHash = HashToken(rawRefreshToken),

            ExpiresAtUtc = now.AddDays(_jwt.RefreshTokenDays)
        });

        await db.SaveChangesAsync(cancellationToken);

        var response = new AuthTokenResponse(
            accessToken,
            expires,
            new AuthUser(
                user.Id,
                user.BusinessId,
                user.FullName,
                user.Email ?? string.Empty,
                businessName,
                user.PhoneNumber,
                user.PreferredLanguage,
                user.ProfileImageUrl));

        return new AuthTokenResult(
            response,
            rawRefreshToken);
    }

    // SECURITY HELPERS.

    private string HashCode(
        string purpose,
        string normalizedEmail,
        string code)
    {
        var payload = Encoding.UTF8.GetBytes(
            $"{purpose}:{normalizedEmail}:{code}");

        var key = Encoding.UTF8.GetBytes(_jwt.Secret);

        return Convert.ToHexString(
            HMACSHA256.HashData(key, payload));
    }

    private bool CodeMatches(
        string purpose,
        string normalizedEmail,
        string suppliedCode,
        string storedHash)
    {
        var expected = Convert.FromHexString(storedHash);

        var actual = Convert.FromHexString(
            HashCode(purpose, normalizedEmail, suppliedCode));

        return CryptographicOperations.FixedTimeEquals(
            expected,
            actual);
    }

    private static string GenerateCode()
    {
        return RandomNumberGenerator
            .GetInt32(0, 1_000_000)
            .ToString("D6");
    }

    private static string NormalizeEmail(string email)
    {
        return email.Trim().ToUpperInvariant();
    }

    private static string HashToken(string token)
    {
        return Convert.ToHexString(
            SHA256.HashData(
                Encoding.UTF8.GetBytes(token)));
    }

    private static int GetRemainingCooldown(
        DateTime lastSentAtUtc,
        DateTime nowUtc)
    {
        var remaining =
            CodeResendCooldown - (nowUtc - lastSentAtUtc);

        return remaining > TimeSpan.Zero
            ? (int)Math.Ceiling(remaining.TotalSeconds)
            : 0;
    }
}