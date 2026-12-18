# LManage backend

ASP.NET Core 10 Web API using SQL Server and Entity Framework Core. The backend is a modular monolith split into Domain, Application, Infrastructure and API projects.

## Included modules

- Existing registration/login/refresh/logout authentication contract (JWT access token plus HttpOnly refresh cookie).
- User and business profile endpoints, including profile and password changes.
- Business-scoped customer and supplier CRUD, one-time profile conversion and transaction histories.
- Receivables and payables with full/partial payment recording.
- Append-only principal adjustments and reversible debt/payment records.
- Dashboard summary, recent activity, monthly cash-flow activity and attention items.
- Credit-limit enforcement and change history.
- Explainable private customer credit score and score history.
- Repayment plans with weekly, bi-weekly and monthly installments.
- In-app notifications, notification preferences and reminder records.
- Receivables/payables/collections/overdue/customer performance/cash-flow reports and CSV exports.
- Read-only, deterministic AI Debt Advisor fallback with persisted conversations and feedback.
- Business-scoped audit history.

## Requirements

- .NET 10 SDK
- SQL Server reachable by the API
- `dotnet-ef` 10.0.16 for EF Core migrations

## Configure local settings

Prefer User Secrets for local development:

```bash
cd src/LManage.API
dotnet user-secrets init
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Server=localhost,1433;Database=LManageDb;User Id=sa;Password=YOUR_SQL_PASSWORD;Encrypt=True;TrustServerCertificate=True;"
dotnet user-secrets set "Jwt:Secret" "REPLACE_WITH_A_RANDOM_SECRET_AT_LEAST_32_BYTES_LONG"
```

For production, set secrets through the hosting provider. Set `Auth:RefreshCookie:Secure=true`. When the frontend and API are on different sites, use `Auth:RefreshCookie:SameSite=None`, HTTPS, and the exact frontend origin in `Cors:AllowedOrigins`.

## Restore, migrate and run

From the backend directory:

```bash
dotnet restore LManage.sln
# Generate InitialCreate only for a genuinely fresh database with no existing schema/migration history.
# For an existing database/migration snapshot, use AddLManageFeatureModules.
dotnet ef migrations add AddLManageFeatureModules --project src/LManage.Infrastructure --startup-project src/LManage.API --output-dir Persistence/Migrations
dotnet ef database update --project src/LManage.Infrastructure --startup-project src/LManage.API
dotnet build LManage.sln
dotnet run --project src/LManage.API
```

The API launch profile selects Development and listens at `http://localhost:5000`. Swagger is available at `/swagger`, root status at `/`, and health at `/health`. HTTPS redirection is disabled in Development so the local HTTP profile does not emit the missing-HTTPS-port warning; production still redirects to HTTPS.

## Customer and supplier profile creation

`POST /api/customers` and `POST /api/suppliers` accept `profileType` as `Permanent` (default) or `OneTime`. One-time customers cannot be assigned a credit limit. A profile created automatically during a receivable/payable transaction uses `saveAsPermanent` to choose its initial profile type. Conversion keeps the same profile ID and linked transaction history.

## Authentication contract

- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/refresh` (reads HttpOnly refresh cookie)
- `POST /api/auth/logout`

The access token is returned in JSON and should be held in frontend memory. The refresh token is never returned in JSON or stored in localStorage; it is set as an HttpOnly cookie. Send credentials for refresh/logout calls (`withCredentials: true` in Axios).

## Financial data rules

- Never use `float` or `double` for money.
- Outstanding = original amount + active adjustments increasing principal - active adjustments decreasing principal - active payments.
- Debt transactions and payments are reversed, not deleted. Reversed rows remain available for audit but do not contribute to balances or reports.
- Payment overages and credit-limit overages are rejected.
- A customer credit limit cannot be lower than their current receivable balance.
- One-time customer/supplier profiles can be converted without changing their IDs or moving their transactions.
- Customer credit scores are private, explainable business indicators; they are not official credit bureau scores.

## Integration boundaries and known limitations

- AI Debt Advisor currently uses a deterministic `RulesBasedAdvisor` fallback over verified database records. There is no external LLM provider configured in this source package.
- In-app reminders can be sent. Email/SMS/WhatsApp channels need a provider and background worker; the API returns `501 Not Implemented` for those delivery attempts instead of claiming they were sent.
- No automated recurring reminder scheduler is configured yet.
- Image upload/storage is not integrated; profile image accepts an absolute HTTP(S) URL.
- External cash balances, inventory value and bank integration are not modelled. Cash-flow reports therefore describe recorded LManage credit/payment activity, not full accounting cash flow.

See `docs/API-ENDPOINTS.md` for the full route contract and `docs/DATABASE-MIGRATION.md` for the required schema migration steps. The archive does not include a generated migration because its source upload did not contain the prior migration snapshot; generate the additive migration from your actual working repository.
