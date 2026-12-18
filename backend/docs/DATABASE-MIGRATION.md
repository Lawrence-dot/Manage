# Database migration notes

The feature modules add EF Core model objects and columns. The ZIP supplied for this implementation did not contain the existing migration source files or a model snapshot, and the build environment does not have the .NET SDK. For that reason, a generated EF migration is not included rather than fabricating one against an unknown snapshot.

The schema additions are:

- `DebtTransactions`: `IsReversed`, `ReversedAtUtc`, `ReversalReason`, `ReversedByUserId`.
- `Payments`: `RepaymentInstallmentId`, `IsReversed`, `ReversedAtUtc`, `ReversalReason`.
- New tables: `DebtAdjustments`, `CreditLimitHistories`, `CreditScoreHistories`, `RepaymentPlans`, `RepaymentInstallments`, `Notifications`, `NotificationPreferences`, `Reminders`, `AuditLogs`, `AiConversations`, `AiMessages`.

## Generate the migration on the existing solution

Preserve the migration files and `AppDbContextModelSnapshot` (or `LManageDbContextModelSnapshot`) from your actual working repository. Merge the source changes, restore packages, then run from the backend solution directory:

```bash
dotnet tool update --global dotnet-ef --version 10.0.16

dotnet restore LManage.sln

dotnet ef migrations add AddLManageFeatureModules \
  --project src/LManage.Infrastructure \
  --startup-project src/LManage.API \
  --output-dir Persistence/Migrations

dotnet ef database update \
  --project src/LManage.Infrastructure \
  --startup-project src/LManage.API
```

If this is a completely fresh database and there is no existing migration history, use `InitialCreate` instead of `AddLManageFeatureModules`. Do not run an `InitialCreate` against a database that already has the Identity and core LManage tables.

After scaffolding, inspect the generated migration before applying it. It should add the two sets of columns and create the eleven tables listed above; it should not drop or recreate `AspNetUsers`, existing businesses, customers, suppliers, debt transactions or payments.
