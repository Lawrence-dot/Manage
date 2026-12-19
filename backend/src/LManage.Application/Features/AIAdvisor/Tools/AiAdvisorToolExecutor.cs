
using System.Globalization;
using System.Text.Json.Nodes;
using LManage.Application.Abstractions;
using LManage.Application.Features.AiAdvisor.Drafts;
using LManage.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace LManage.Application.Features.AiAdvisor.Tools;

public sealed class AiAdvisorToolExecutor(
    IAiAdvisorToolDataSource dataSource,
    IAppDbContext db,
    IAiTransactionDraftService draftService,
    ICurrentBusiness currentBusiness,
    ICounterpartySelectionTokenService selectionTokens)
{
    private static readonly TimeSpan SelectionTokenLifetime = TimeSpan.FromMinutes(5);
    public IReadOnlyList<JsonObject> GetToolDefinitions()
    {
        return
        [
            CreateTool(
                "get_financial_summary",
                "Get the business financial summary, including receivables, payables, outstanding balances and payment activity. Optional dates can restrict period activity.",
                new JsonObject
                {
                    ["fromDate"] = OptionalDateSchema(
                        "Optional start date in yyyy-MM-dd format. Use null when no start date is specified."),
                    ["toDate"] = OptionalDateSchema(
                        "Optional end date in yyyy-MM-dd format. Use null when no end date is specified.")
                }),

            CreateTool(
                "get_top_debtors",
                "Get customers ranked by their highest outstanding debt balances.",
                new JsonObject
                {
                    ["take"] = new JsonObject
                    {
                        ["type"] = "integer",
                        ["description"] = "Number of customers to return, between 1 and 10. Defaults to 5."
                    }
                }),

            CreateTool(
                "get_overdue_debts",
                "Get overdue unpaid debts belonging to the business, including customer receivables and supplier payables.",
                new JsonObject
                {
                    ["take"] = new JsonObject
                    {
                        ["type"] = "integer",
                        ["description"] = "Maximum number of overdue debts to return, between 1 and 10. Defaults to 5."
                    }
                }),

            CreateTool(
                "get_customer_debt_details",
                "Get a customer's debt details, outstanding balances, adjustments and payment history.",
                new JsonObject
                {
                    ["customerName"] = new JsonObject
                    {
                        ["type"] = "string",
                        ["description"] = "The customer's exact name."
                    },
                    ["phoneNumber"] = OptionalStringSchema(
                        "Optional phone number used to distinguish customers with the same name.")
                },
                ["customerName"]),

            CreateTool(
                "get_customer_credit_profile",
                """
                Assess an existing customer's historical repayment behaviour and credit profile.
                Returns their total credit, total repaid, outstanding balance, repayment rate,
                fully repaid debts, partially paid debts, unpaid debts, overdue debts,
                and available repayment timing information.
                Use this when the user asks whether a customer is credible, trustworthy,
                reliable, or has a good repayment history.
                Never guarantee future repayment or invent a credit score.
                """,
                new JsonObject
                {
                    ["customerName"] = new JsonObject
                    {
                        ["type"] = "string",
                        ["description"] = "The customer's exact name."
                    },
                    ["phoneNumber"] = OptionalStringSchema(
                        "Optional phone number used to distinguish customers with the same name.")
                },
                ["customerName"]),

            CreateTool(
                "get_cash_flow_summary",
                "Summarise payments received from customers and payments made to suppliers over an optional date range.",
                new JsonObject
                {
                    ["fromDate"] = OptionalDateSchema(
                        "Optional start date in yyyy-MM-dd format. Use null when no start date is specified."),
                    ["toDate"] = OptionalDateSchema(
                        "Optional end date in yyyy-MM-dd format. Use null when no end date is specified.")
                }),

            CreateTool(
                "find_customer",
                "Search existing customers by name or phone number. Returns display names, phone numbers and short-lived protected selection tokens. Never expose or invent database IDs. Use the token internally when preparing a credit draft.",
                new JsonObject
                {
                    ["searchTerm"] = new JsonObject
                    {
                        ["type"] = "string",
                        ["description"] = "Customer name or full/partial phone number."
                    }
                },
                ["searchTerm"]),

            CreateTool(
                "find_supplier",
                "Search existing suppliers by name or phone number. Returns display names, phone numbers and short-lived protected selection tokens. Use the token internally when preparing a credit draft. Never expose database IDs.",
                new JsonObject
                {
                    ["searchTerm"] = new JsonObject
                    {
                        ["type"] = "string",
                        ["description"] = "Supplier name or full/partial phone number."
                    }
                },
                ["searchTerm"]),

            CreateTool(
                "prepare_credit_batch",
                """
                Prepare one or more credit transactions for user confirmation.
                Customer credit uses Receivable and requires customerSelectionToken.
                Supplier credit uses Payable and requires supplierSelectionToken.
                Use only unexpired tokens returned by the matching lookup tool. Never pass or invent database IDs.
                Each transaction requires direction, amount and description.
                Do not claim transactions have been recorded. This only creates
                a pending draft. The user must confirm separately.
                """,
                new JsonObject
                {
                    ["items"] = new JsonObject
                    {
                        ["type"] = "array",
                        ["minItems"] = 1,
                        ["maxItems"] = 20,
                        ["description"] = "The transactions to prepare in one batch.",
                        ["items"] = new JsonObject
                        {
                            ["type"] = "object",
                            ["properties"] = new JsonObject
                            {
                                ["direction"] = new JsonObject
                                {
                                    ["type"] = "string",
                                    ["enum"] = new JsonArray
                                    {
                                        "Receivable",
                                        "Payable"
                                    },
                                    ["description"] = "Receivable for customer credit; Payable for supplier credit."
                                },
                                ["customerSelectionToken"] = OptionalStringSchema(
                                    "Short-lived token returned by find_customer. Required for Receivable transactions."),
                                ["supplierSelectionToken"] = OptionalStringSchema(
                                    "Short-lived token returned by find_supplier. Required for Payable transactions."),
                                ["amount"] = new JsonObject
                                {
                                    ["type"] = "number",
                                    ["exclusiveMinimum"] = 0,
                                    ["description"] = "Positive transaction amount."
                                },
                                ["description"] = new JsonObject
                                {
                                    ["type"] = "string",
                                    ["description"] = "Description of the credit transaction."
                                },
                                ["transactionDate"] = OptionalDateSchema(
                                    "Optional transaction date in yyyy-MM-dd format."),
                                ["dueDate"] = OptionalDateSchema(
                                    "Optional repayment due date in yyyy-MM-dd format.")
                            },
                            ["required"] = new JsonArray
                            {
                                "direction",
                                "amount",
                                "description"
                            },
                            ["additionalProperties"] = false
                        }
                    }
                },
                ["items"])
        ];
    }

    public async Task<object?> ExecuteAsync(
        string toolName,
        JsonObject arguments,
        Guid businessId,
        Guid conversationId,
        CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(toolName);
        ArgumentNullException.ThrowIfNull(arguments);

        if (businessId == Guid.Empty)
        {
            throw new ArgumentException(
                "A valid business ID is required.",
                nameof(businessId));
        }

        cancellationToken.ThrowIfCancellationRequested();

        return toolName switch
        {
            "get_financial_summary" => await ExecuteFinancialSummaryAsync(
                arguments,
                businessId,
                cancellationToken),

            "get_top_debtors" => await ExecuteTopDebtorsAsync(
                arguments,
                businessId,
                cancellationToken),

            "get_overdue_debts" => await ExecuteOverdueDebtsAsync(
                arguments,
                businessId,
                cancellationToken),

            "get_customer_debt_details" => await ExecuteCustomerDebtDetailsAsync(
                arguments,
                businessId,
                cancellationToken),

            "get_customer_credit_profile" => await ExecuteCustomerCreditProfileAsync(
                arguments,
                businessId,
                cancellationToken),

            "get_cash_flow_summary" => await ExecuteCashFlowSummaryAsync(
                arguments,
                businessId,
                cancellationToken),

            "find_customer" => await ExecuteFindCustomerAsync(
                arguments,
                businessId,
                cancellationToken),

            "find_supplier" => await ExecuteFindSupplierAsync(
                arguments,
                businessId,
                cancellationToken),

            "prepare_credit_batch" => await ExecutePrepareCreditBatchAsync(
                arguments,
                businessId,
                conversationId,
                cancellationToken),

            _ => throw new ArgumentException(
                $"Unsupported AI Advisor tool: {toolName}.",
                nameof(toolName))
        };
    }

    private async Task<object?> ExecuteFinancialSummaryAsync(
        JsonObject arguments,
        Guid businessId,
        CancellationToken cancellationToken)
    {
        ValidateArguments(arguments, "fromDate", "toDate");

        var fromDate = ReadDate(arguments, "fromDate");
        var toDate = ReadDate(arguments, "toDate");

        ValidateDateRange(fromDate, toDate);

        return await dataSource.GetFinancialSummaryAsync(
            businessId,
            fromDate,
            toDate,
            cancellationToken);
    }

    private async Task<object?> ExecuteTopDebtorsAsync(
        JsonObject arguments,
        Guid businessId,
        CancellationToken cancellationToken)
    {
        ValidateArguments(arguments, "take");

        return await dataSource.GetTopDebtorsAsync(
            businessId,
            ReadTake(arguments),
            cancellationToken);
    }

    private async Task<object?> ExecuteOverdueDebtsAsync(
        JsonObject arguments,
        Guid businessId,
        CancellationToken cancellationToken)
    {
        ValidateArguments(arguments, "take");

        return await dataSource.GetOverdueDebtsAsync(
            businessId,
            ReadTake(arguments),
            cancellationToken);
    }

    private async Task<object?> ExecuteCustomerDebtDetailsAsync(
        JsonObject arguments,
        Guid businessId,
        CancellationToken cancellationToken)
    {
        ValidateArguments(arguments, "customerName", "phoneNumber");

        var customerName = ReadRequiredString(arguments, "customerName", 100);
        var phoneNumber = ReadNullableString(arguments, "phoneNumber");

        return await dataSource.GetCustomerDebtDetailsAsync(
            businessId,
            customerName,
            phoneNumber,
            cancellationToken);
    }

    private async Task<object?> ExecuteCustomerCreditProfileAsync(
        JsonObject arguments,
        Guid businessId,
        CancellationToken cancellationToken)
    {
        ValidateArguments(arguments, "customerName", "phoneNumber");

        var customerName = ReadRequiredString(arguments, "customerName", 100);
        var phoneNumber = ReadNullableString(arguments, "phoneNumber");

        return await dataSource.GetCustomerCreditProfileAsync(
            businessId,
            customerName,
            phoneNumber,
            cancellationToken);
    }

    private async Task<object?> ExecuteCashFlowSummaryAsync(
        JsonObject arguments,
        Guid businessId,
        CancellationToken cancellationToken)
    {
        ValidateArguments(arguments, "fromDate", "toDate");

        var fromDate = ReadDate(arguments, "fromDate");
        var toDate = ReadDate(arguments, "toDate");

        ValidateDateRange(fromDate, toDate);

        return await dataSource.GetCashFlowSummaryAsync(
            businessId,
            fromDate,
            toDate,
            cancellationToken);
    }

    private async Task<object> ExecuteFindCustomerAsync(
        JsonObject arguments,
        Guid businessId,
        CancellationToken cancellationToken)
    {
        ValidateArguments(arguments, "searchTerm");

        var searchTerm = ReadRequiredString(arguments, "searchTerm", 100);
        var phoneSearch = NormalizePhoneSearch(searchTerm);

        var customers = await db.Customers
            .AsNoTracking()
            .Where(x => x.BusinessId == businessId &&
                (x.Name.Contains(searchTerm) ||
                 (phoneSearch != null && x.PhoneNumber != null && x.PhoneNumber.Contains(phoneSearch))))
            .OrderBy(x => x.Name)
            .ThenBy(x => x.PhoneNumber)
            .Take(10)
            .Select(x => new { x.Id, x.Name, x.PhoneNumber })
            .ToListAsync(cancellationToken);

        var matches = customers.Select(x => new
        {
            name = x.Name,
            phoneNumber = x.PhoneNumber,
            canUseForCredit = !string.IsNullOrWhiteSpace(x.PhoneNumber),
            selectionToken = string.IsNullOrWhiteSpace(x.PhoneNumber)
                ? null
                : CreateSelectionToken("customer", x.Id, businessId)
        }).ToList();

        return new
        {
            success = true,
            count = matches.Count,
            matches,
            instruction = matches.Count switch
            {
                0 => "No matching customer was found. Ask the user to clarify or register the customer first.",
                1 when !matches[0].canUseForCredit => "The customer exists but has no phone number. Ask the user to update the customer profile with a phone number before recording credit.",
                1 => "One matching customer was found. Confirm the displayed name and phone number with the user, then use its selection token internally.",
                _ => "Multiple matches were found. Ask the user to choose using the displayed phone number. If a match has no phone number, it cannot be used for AI credit recording until updated. Search again using the selected phone number before preparing the draft."
            }
        };
    }

    private async Task<object> ExecuteFindSupplierAsync(
        JsonObject arguments,
        Guid businessId,
        CancellationToken cancellationToken)
    {
        ValidateArguments(arguments, "searchTerm");

        var searchTerm = ReadRequiredString(arguments, "searchTerm", 100);
        var phoneSearch = NormalizePhoneSearch(searchTerm);

        var suppliers = await db.Suppliers
            .AsNoTracking()
            .Where(x => x.BusinessId == businessId &&
                (x.Name.Contains(searchTerm) ||
                 (phoneSearch != null && x.PhoneNumber != null && x.PhoneNumber.Contains(phoneSearch))))
            .OrderBy(x => x.Name)
            .ThenBy(x => x.PhoneNumber)
            .Take(10)
            .Select(x => new { x.Id, x.Name, x.PhoneNumber })
            .ToListAsync(cancellationToken);

        var matches = suppliers.Select(x => new
        {
            name = x.Name,
            phoneNumber = x.PhoneNumber,
            selectionToken = CreateSelectionToken("supplier", x.Id, businessId)
        }).ToList();

        return new
        {
            success = true,
            count = matches.Count,
            matches,
            instruction = matches.Count switch
            {
                0 => "No matching supplier was found. Ask the user to clarify or register the supplier first.",
                1 => "One matching supplier was found. Confirm the displayed name with the user, then use its selection token internally.",
                _ => "Multiple matching suppliers were found. Ask the user to identify the correct supplier, preferably by phone number, then search again before preparing the draft."
            }
        };
    }

    private async Task<object> ExecutePrepareCreditBatchAsync(
        JsonObject arguments,
        Guid businessId,
        Guid conversationId,
        CancellationToken cancellationToken)
    {
        ValidateArguments(arguments, "items");

        if (conversationId == Guid.Empty)
        {
            throw new ArgumentException(
                "A valid conversation ID is required.");
        }

        if (arguments["items"] is not JsonArray itemsArray)
        {
            throw new ArgumentException(
                "'items' must be an array.");
        }

        if (itemsArray.Count is < 1 or > 20)
        {
            throw new ArgumentException(
                "A batch must contain between 1 and 20 transactions.");
        }

        var requests = new List<CreateAiTransactionDraftItemRequest>();

        foreach (var node in itemsArray)
        {
            if (node is not JsonObject item)
            {
                throw new ArgumentException(
                    "Every transaction item must be a JSON object.");
            }

            ValidateArguments(
                item,
                "direction",
                "customerSelectionToken",
                "supplierSelectionToken",
                "amount",
                "description",
                "transactionDate",
                "dueDate");

            var directionText = ReadRequiredString(
                item,
                "direction",
                20);

            if (!Enum.TryParse<DebtDirection>(
                    directionText,
                    true,
                    out var direction) ||
                !Enum.IsDefined(direction))
            {
                throw new ArgumentException(
                    "Invalid transaction direction. Use Receivable or Payable.");
            }

            var customerToken = ReadNullableString(item, "customerSelectionToken");
            var supplierToken = ReadNullableString(item, "supplierSelectionToken");
        Guid? customerId = customerToken is null
            ? null
            : ResolveSelectionToken(customerToken, "customer", businessId);

        Guid? supplierId = supplierToken is null
            ? null
    : ResolveSelectionToken(supplierToken, "supplier", businessId);
            var amount = ReadAmount(item);

            var description = ReadRequiredString(
                item,
                "description",
                250);

            var transactionDate = ReadNullableDateTime(
                item,
                "transactionDate");

            var dueDate = ReadNullableDateTime(
                item,
                "dueDate");

            requests.Add(new CreateAiTransactionDraftItemRequest(
                direction,
                customerId,
                supplierId,
                amount,
                description,
                transactionDate,
                dueDate));
        }

        var draft = await draftService.CreateAsync(
            conversationId,
            requests,
            cancellationToken);

        return new
        {
            success = true,
            message = "Transaction draft prepared successfully. No financial transactions have been recorded yet.",
            requiresUserConfirmation = true,
            draft
        };
    }

    private static JsonObject CreateTool(
        string name,
        string description,
        JsonObject properties,
        params string[] required)
    {
        var requiredArray = new JsonArray();

        foreach (var property in required)
        {
            requiredArray.Add(property);
        }

        return new JsonObject
        {
            ["type"] = "function",
            ["function"] = new JsonObject
            {
                ["name"] = name,
                ["description"] = description,
                ["parameters"] = new JsonObject
                {
                    ["type"] = "object",
                    ["properties"] = properties,
                    ["required"] = requiredArray,
                    ["additionalProperties"] = false
                }
            }
        };
    }

    private static JsonObject OptionalDateSchema(string description)
    {
        return new JsonObject
        {
            ["type"] = new JsonArray
            {
                JsonValue.Create("string"),
                JsonValue.Create("null")
            },
            ["description"] = description
        };
    }

    private static JsonObject OptionalStringSchema(string description)
    {
        return new JsonObject
        {
            ["type"] = new JsonArray
            {
                JsonValue.Create("string"),
                JsonValue.Create("null")
            },
            ["description"] = description
        };
    }

    private string CreateSelectionToken(string entityType, Guid entityId, Guid businessId)
    {
        return selectionTokens.Create(
            entityType,
            entityId,
            businessId,
            currentBusiness.UserId,
            SelectionTokenLifetime);
    }

    private Guid ResolveSelectionToken(string token, string expectedType, Guid businessId)
    {
        if (!selectionTokens.TryResolve(
                token,
                expectedType,
                businessId,
                currentBusiness.UserId,
                out var entityId))
        {
            throw new ArgumentException(
                "The customer or supplier selection has expired or could not be verified. Search again.");
        }

        return entityId;
    }

    private static string? NormalizePhoneSearch(string value)
    {
        var digits = new string(value.Where(char.IsDigit).ToArray());
        if (digits.Length < 4)
            return null;

        if (digits.StartsWith("234", StringComparison.Ordinal) && digits.Length >= 13)
            digits = digits[3..];
        else if (digits.StartsWith('0'))
            digits = digits[1..];

        return digits.Length >= 4 ? digits : null;
    }

    private static string? ReadNullableString(JsonObject arguments, string propertyName)
    {
        if (!arguments.TryGetPropertyValue(propertyName, out var node) || node is null)
            return null;

        if (node is not JsonValue valueNode ||
            !valueNode.TryGetValue<string>(out var value) ||
            string.IsNullOrWhiteSpace(value))
        {
            throw new ArgumentException($"'{propertyName}' must be a non-empty string or null.");
        }

        return value.Trim();
    }

    private static void ValidateArguments(
        JsonObject arguments,
        params string[] allowedArguments)
    {
        var allowed = new HashSet<string>(
            allowedArguments,
            StringComparer.Ordinal);

        foreach (var property in arguments)
        {
            if (!allowed.Contains(property.Key))
            {
                throw new ArgumentException(
                    $"Unexpected argument '{property.Key}'.");
            }
        }
    }

    private static DateOnly? ReadDate(
        JsonObject arguments,
        string propertyName)
    {
        if (!arguments.TryGetPropertyValue(propertyName, out var node) ||
            node is null)
        {
            return null;
        }

        if (node is not JsonValue valueNode ||
            !valueNode.TryGetValue<string>(out var value))
        {
            throw new ArgumentException(
                $"'{propertyName}' must be a date string or null.");
        }

        if (string.IsNullOrWhiteSpace(value))
        {
            throw new ArgumentException(
                $"'{propertyName}' cannot be an empty date string. Use null instead.");
        }

        if (!DateOnly.TryParseExact(
                value,
                "yyyy-MM-dd",
                CultureInfo.InvariantCulture,
                DateTimeStyles.None,
                out var date))
        {
            throw new ArgumentException(
                $"Invalid '{propertyName}'. Expected yyyy-MM-dd format.");
        }

        return date;
    }

    private static DateTime? ReadNullableDateTime(
        JsonObject arguments,
        string propertyName)
    {
        var date = ReadDate(arguments, propertyName);

        return date.HasValue
            ? DateTime.SpecifyKind(
                date.Value.ToDateTime(TimeOnly.MinValue),
                DateTimeKind.Utc)
            : null;
    }

    private static decimal ReadAmount(JsonObject arguments)
    {
        if (!arguments.TryGetPropertyValue("amount", out var node) ||
            node is not JsonValue valueNode ||
            !valueNode.TryGetValue<decimal>(out var amount) ||
            amount <= 0 ||
            amount != decimal.Round(amount, 2))
        {
            throw new ArgumentException(
                "'amount' must be a positive number with at most two decimal places.");
        }

        return amount;
    }

    private static int ReadTake(JsonObject arguments)
    {
        if (!arguments.TryGetPropertyValue("take", out var node) ||
            node is null)
        {
            return 5;
        }

        if (node is not JsonValue valueNode ||
            !valueNode.TryGetValue<int>(out var take))
        {
            throw new ArgumentException(
                "'take' must be an integer between 1 and 10.");
        }

        if (take < 1 || take > 10)
        {
            throw new ArgumentException(
                "'take' must be between 1 and 10.");
        }

        return take;
    }

    private static string ReadRequiredString(
        JsonObject arguments,
        string propertyName,
        int maxLength)
    {
        if (!arguments.TryGetPropertyValue(propertyName, out var node) ||
            node is not JsonValue valueNode ||
            !valueNode.TryGetValue<string>(out var value) ||
            string.IsNullOrWhiteSpace(value))
        {
            throw new ArgumentException(
                $"'{propertyName}' is required.");
        }

        var result = value.Trim();

        if (result.Length > maxLength)
        {
            throw new ArgumentException(
                $"'{propertyName}' cannot exceed {maxLength} characters.");
        }

        return result;
    }

    private static void ValidateDateRange(
        DateOnly? fromDate,
        DateOnly? toDate)
    {
        if (fromDate.HasValue &&
            toDate.HasValue &&
            fromDate.Value > toDate.Value)
        {
            throw new ArgumentException(
                "The start date cannot be later than the end date.");
        }
    }
}
