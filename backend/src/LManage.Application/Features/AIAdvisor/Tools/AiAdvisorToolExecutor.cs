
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
    IAiTransactionDraftService draftService)
{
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
                        ["description"] = "The customer's name to search for."
                    }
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
                "Search for existing customers belonging to this business. Use this before preparing a customer credit transaction. Never invent customer IDs.",
                new JsonObject
                {
                    ["searchTerm"] = new JsonObject
                    {
                        ["type"] = "string",
                        ["description"] = "Customer name or part of the customer's name."
                    }
                },
                ["searchTerm"]),

            CreateTool(
                "find_supplier",
                "Search for existing suppliers belonging to this business. Use this before preparing a supplier credit transaction. Never invent supplier IDs.",
                new JsonObject
                {
                    ["searchTerm"] = new JsonObject
                    {
                        ["type"] = "string",
                        ["description"] = "Supplier name or part of the supplier's name."
                    }
                },
                ["searchTerm"]),

            CreateTool(
                "prepare_credit_batch",
                """
                Prepare one or more credit transactions for user confirmation.
                Customer credit uses Receivable and requires customerId.
                Supplier credit uses Payable and requires supplierId.
                Use IDs returned by find_customer or find_supplier.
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
                                ["customerId"] = OptionalGuidSchema(
                                    "Existing customer ID. Required for Receivable transactions."),
                                ["supplierId"] = OptionalGuidSchema(
                                    "Existing supplier ID. Required for Payable transactions."),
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
        ValidateArguments(arguments, "customerName");

        var customerName = ReadRequiredString(
            arguments,
            "customerName",
            100);

        return await dataSource.GetCustomerDebtDetailsAsync(
            businessId,
            customerName,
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

        var searchTerm = ReadRequiredString(
            arguments,
            "searchTerm",
            100);

        var customers = await db.Customers
            .AsNoTracking()
            .Where(x =>
                x.BusinessId == businessId &&
                x.Name.Contains(searchTerm))
            .OrderBy(x => x.Name)
            .Take(10)
            .Select(x => new
            {
                id = x.Id,
                name = x.Name,
                phoneNumber = x.PhoneNumber
            })
            .ToListAsync(cancellationToken);

        return new
        {
            success = true,
            count = customers.Count,
            matches = customers,
            instruction = customers.Count switch
            {
                0 => "No matching customer was found. Ask the user to clarify or register the customer first.",
                1 => "One matching customer was found. Use this customer's ID when preparing the transaction.",
                _ => "Multiple matching customers were found. Ask the user to identify the correct customer before preparing the transaction."
            }
        };
    }

    private async Task<object> ExecuteFindSupplierAsync(
        JsonObject arguments,
        Guid businessId,
        CancellationToken cancellationToken)
    {
        ValidateArguments(arguments, "searchTerm");

        var searchTerm = ReadRequiredString(
            arguments,
            "searchTerm",
            100);

        var suppliers = await db.Suppliers
            .AsNoTracking()
            .Where(x =>
                x.BusinessId == businessId &&
                x.Name.Contains(searchTerm))
            .OrderBy(x => x.Name)
            .Take(10)
            .Select(x => new
            {
                id = x.Id,
                name = x.Name,
                phoneNumber = x.PhoneNumber
            })
            .ToListAsync(cancellationToken);

        return new
        {
            success = true,
            count = suppliers.Count,
            matches = suppliers,
            instruction = suppliers.Count switch
            {
                0 => "No matching supplier was found. Ask the user to clarify or register the supplier first.",
                1 => "One matching supplier was found. Use this supplier's ID when preparing the transaction.",
                _ => "Multiple matching suppliers were found. Ask the user to identify the correct supplier before preparing the transaction."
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
                "customerId",
                "supplierId",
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

            var customerId = ReadNullableGuid(item, "customerId");
            var supplierId = ReadNullableGuid(item, "supplierId");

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

    private static JsonObject OptionalGuidSchema(string description)
    {
        return new JsonObject
        {
            ["type"] = new JsonArray
            {
                JsonValue.Create("string"),
                JsonValue.Create("null")
            },
            ["format"] = "uuid",
            ["description"] = description
        };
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

    private static Guid? ReadNullableGuid(
        JsonObject arguments,
        string propertyName)
    {
        if (!arguments.TryGetPropertyValue(propertyName, out var node) ||
            node is null)
        {
            return null;
        }

        if (node is not JsonValue valueNode ||
            !valueNode.TryGetValue<string>(out var value) ||
            !Guid.TryParse(value, out var id) ||
            id == Guid.Empty)
        {
            throw new ArgumentException(
                $"'{propertyName}' must be a valid GUID or null.");
        }

        return id;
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
