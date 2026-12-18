# LManage API endpoint catalogue

Base URL for local development: `http://localhost:5000`

Swagger (Development only): `/swagger`
Health: `GET /health` (liveness), `GET /health/ready` (SQL Server readiness)
Root status: `GET /`

Unless marked **Public**, endpoints require `Authorization: Bearer <accessToken>`. All financial reads and writes are scoped to the authenticated user's `BusinessId`.

## Authentication

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/auth/register` | Create business and initial user |
| POST | `/api/auth/login` | Sign in |
| POST | `/api/auth/refresh` | Rotate refresh token from HttpOnly cookie |
| POST | `/api/auth/logout` | Revoke refresh token and clear cookie |

Registration and login retain the existing contract. The access token is returned in JSON and should be kept in frontend memory. The refresh token is only issued as an HttpOnly cookie; the frontend must send credentials.

## User and business profiles

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/users/me` | Read current user's profile |
| PUT | `/api/users/me` | Update name, phone, language and image URL |
| PUT | `/api/users/me/password` | Change password and revoke refresh sessions |
| GET | `/api/businesses/current` | Read current business profile |
| PUT | `/api/businesses/current` | Update business name, currency, phone and address |

## Dashboard

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/dashboard/summary` | Receivables, payables, net outstanding, overdue and upcoming balances |
| GET | `/api/dashboard/recent-activity?take=15` | Recent credit records and payments |
| GET | `/api/dashboard/cash-flow?months=6` | Monthly credit creation and payment activity |
| GET | `/api/dashboard/attention-items?daysAhead=7` | Overdue and upcoming due-date items |

Cash-flow figures are based on recorded transactions and payments. They are not a bank balance or a full cash accounting statement.

## Customers

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/customers?search=` | Search/list customers |
| GET | `/api/customers/{id}` | Customer profile and financial totals |
| POST | `/api/customers` | Create permanent or one-time customer (`profileType`) |
| PUT | `/api/customers/{id}` | Update customer name, phone and notes (credit limits use the dedicated endpoint) |
| POST | `/api/customers/{id}/convert` | Convert one-time profile to permanent |
| GET | `/api/customers/{id}/transactions?page=1&pageSize=20&fromUtc=&toUtc=` | Paginated transaction and payment history |
| GET | `/api/customers/{id}/credit-score` | Current explainable score result |
| POST | `/api/customers/{id}/credit-score/recalculate` | Calculate and persist a score snapshot |
| GET | `/api/customers/{id}/credit-score/history` | Previous score snapshots |
| PUT | `/api/customers/{id}/credit-limit` | Change or clear credit limit, with history |
| GET | `/api/customers/{id}/credit-limit/history` | Credit-limit change history |

Credit score is private to the business. A score is not issued until at least three receivable transactions exist. It is a business-specific indicator, not a credit-bureau score. One-time profiles are not eligible until converted.

## Suppliers

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/suppliers?search=` | Search/list suppliers |
| GET | `/api/suppliers/{id}` | Supplier profile and financial totals |
| POST | `/api/suppliers` | Create permanent or one-time supplier (`profileType`) |
| PUT | `/api/suppliers/{id}` | Update supplier details |
| POST | `/api/suppliers/{id}/convert` | Convert one-time profile to permanent |
| GET | `/api/suppliers/{id}/transactions?page=1&pageSize=20&fromUtc=&toUtc=` | Paginated transaction and payment history |

## Debt transactions and payments

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/debt-transactions/receivables` | Customer debts |
| POST | `/api/debt-transactions/receivables` | Record customer credit sale |
| GET | `/api/debt-transactions/payables` | Supplier debts |
| POST | `/api/debt-transactions/payables` | Record supplier credit purchase |
| GET | `/api/debt-transactions/{id}` | Debt detail, payment ledger (including reversed entries) and adjustment history |
| POST | `/api/debt-transactions/{id}/payments` | Record full or partial payment |
| POST | `/api/debt-transactions/{id}/adjustments` | Append principal increase/decrease with reason |
| POST | `/api/debt-transactions/{id}/adjustments/{adjustmentId}/reverse` | Reverse an adjustment with reason, if the resulting balance remains valid |
| POST | `/api/debt-transactions/{id}/reverse` | Reverse debt record when no active payments remain |
| GET | `/api/payments?page=1&pageSize=20&fromUtc=&toUtc=&includeReversed=false` | Paginated payment history |
| GET | `/api/payments/{id}` | Payment detail, including reversal state |
| POST | `/api/payments/{id}/reverse` | Reverse payment with reason |

Example quick one-time customer credit sale:

```json
{
  "counterpartyName": "Walk-in customer",
  "counterpartyPhone": null,
  "saveAsPermanent": false,
  "amount": 15000,
  "description": "Rice and cooking oil",
  "transactionDateUtc": "2026-12-18T10:00:00Z",
  "dueDateUtc": "2026-12-25T10:00:00Z"
}
```

Set `saveAsPermanent` to `true` to create a permanent profile as part of the transaction, or supply `counterpartyId` to use an existing profile. Profile conversion preserves the profile ID and all linked records.

Financial balances are derived as: original principal + active principal increases - active principal decreases - active payments. Reversed records are retained for audit but excluded from balances.

## Credit management

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/credit-management/overview` | Credit exposure for all customers, available limits and latest saved scores; one-time customers have no score/limit |
| PUT | `/api/customers/{id}/credit-limit` | Set, change or clear a customer limit |
| GET | `/api/customers/{id}/credit-limit/history` | Limit changes |
| GET | `/api/customers/{id}/credit-score` | Score factors and explanation |
| POST | `/api/customers/{id}/credit-score/recalculate` | Persist latest score snapshot |
| GET | `/api/customers/{id}/credit-score/history` | Score history |

Score starting weights: timeliness 40%, payment consistency 25%, credit utilization 20%, repayment-plan completion 15%. Missing factor data is treated as neutral and explained in the response.

## Repayment plans

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/repayment-plans?status=Active` | List plans |
| GET | `/api/repayment-plans/{id}` | Plan and installment details |
| POST | `/api/repayment-plans` | Create a plan for an open debt |
| PUT | `/api/repayment-plans/{id}` | Update plan title and notes |
| POST | `/api/repayment-plans/{id}/installments/{installmentId}/payments` | Record installment payment |
| POST | `/api/repayment-plans/{id}/cancel` | Cancel active plan |

Plan creation allocates the current outstanding debt into installments using cents so that each installment is positive and the sum exactly matches the outstanding balance. Supported frequencies: `Weekly`, `BiWeekly`, `Monthly`. A payment against a debt with an active plan must be recorded against an installment; cancel the plan before recording an unallocated payment.

## Notifications and reminders

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/notifications?page=1&pageSize=20&unreadOnly=true` | User's notifications |
| GET | `/api/notifications/unread-count` | Unread notification count |
| POST | `/api/notifications/{id}/read` | Mark notification read |
| POST | `/api/notifications/read-all` | Mark all current-user notifications read |
| GET | `/api/notification-preferences` | Read notification preferences |
| PUT | `/api/notification-preferences` | Update notification preferences |
| GET | `/api/reminders?page=1&pageSize=20&status=Pending` | List reminders |
| GET | `/api/reminders/{id}` | Reminder detail |
| POST | `/api/reminders` | Create a reminder |
| POST | `/api/reminders/{id}/send` | Send supported in-app reminder |
| POST | `/api/reminders/{id}/cancel` | Cancel a pending/queued reminder |

In-app reminder delivery is implemented. Email, SMS and WhatsApp delivery endpoints return `501 Not Implemented` until their provider integrations and background delivery worker are configured. They are not falsely marked as delivered.

## Reports

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/reports/receivables?fromUtc=&toUtc=` | Receivables report |
| GET | `/api/reports/payables?fromUtc=&toUtc=` | Payables report |
| GET | `/api/reports/collections?fromUtc=&toUtc=` | Customer collection report |
| GET | `/api/reports/supplier-payments?fromUtc=&toUtc=` | Supplier payment report |
| GET | `/api/reports/overdue?fromUtc=&toUtc=` | Overdue debt report |
| GET | `/api/reports/customer-performance` | Customer repayment performance and latest saved score |
| GET | `/api/reports/cash-flow?fromUtc=&toUtc=` | Monthly recorded credit and repayment activity |
| GET | `/api/reports/{reportType}/export?fromUtc=&toUtc=` | CSV export for `receivables`, `payables`, `overdue`, `collections`, `supplier-payments`, `customer-performance`, `cash-flow` |

## AI Debt Advisor

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/ai-advisor/messages` | Ask a question against verified business records |
| GET | `/api/ai-advisor/conversations` | List current user's conversations |
| GET | `/api/ai-advisor/conversations/{id}` | Read conversation and messages |
| POST | `/api/ai-advisor/conversations/{id}/feedback` | Save 1–5 feedback rating and optional comment |

The current provider is `RulesBasedAdvisor`: a deterministic, database-grounded fallback that answers common finance questions. No external LLM provider is configured in this build. The response explicitly includes the provider name so the frontend can identify the current mode. It does not write financial records.

## Audit history

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/audit-logs?page=1&pageSize=20&entityType=` | Business-scoped audit records |

Financial record creation, adjustment, repayment and reversal operations write audit entries.

## JSON enum values

Enums are serialized as camel-case strings. Examples: `profileType: "oneTime"` or `"permanent"`; debt `direction: "receivable"` or `"payable"`; repayment frequency `"weekly"`, `"biWeekly"` or `"monthly"`; reminder channel `"inApp"`, `"email"`, `"sms"` or `"whatsApp"`.

Example one-time customer profile:

```json
{
  "name": "Walk-in customer",
  "phoneNumber": null,
  "notes": null,
  "profileType": "oneTime",
  "creditLimit": null
}
```

Example permanent supplier profile:

```json
{
  "name": "Akin Wholesale",
  "phoneNumber": "+2348012345678",
  "notes": "Main provisions supplier",
  "profileType": "permanent"
}
```

## Cross-cutting behaviours

- All money amounts use SQL Server `decimal(18,2)`.
- Customer, supplier, debt, payment, report, notification and AI queries are scoped to the current business/user.
- Debt and payment reversals are soft reversals; financial rows are not deleted.
- Overpayment is rejected. Payment and debt creation use serializable transactions where credit-limit or balance races matter.
- All date fields ending in `Utc` should be sent as ISO-8601 UTC timestamps.
- Paginated endpoints clamp or validate page sizes (maximum 100).
- New tables/columns in this build require an EF Core migration against the existing database model before use.
