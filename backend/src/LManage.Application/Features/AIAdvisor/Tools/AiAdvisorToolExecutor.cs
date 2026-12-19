
using System.Globalization;
using System.Text.Json.Nodes;
using LManage.Application.Features.AiAdvisor.Tools;

namespace LManage.Application.Features.AiAdvisor.Tools;

public sealed class AiAdvisorToolExecutor(
    IAiAdvisorToolDataSource dataSource)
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
                })
        ];
    }

    public async Task<object?> ExecuteAsync(
        string toolName,
        JsonObject arguments,
        Guid businessId,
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
        ValidateArguments(
            arguments,
            "fromDate",
            "toDate");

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

        var take = ReadTake(arguments);

        return await dataSource.GetTopDebtorsAsync(
            businessId,
            take,
            cancellationToken);
    }

    private async Task<object?> ExecuteOverdueDebtsAsync(
        JsonObject arguments,
        Guid businessId,
        CancellationToken cancellationToken)
    {
        ValidateArguments(arguments, "take");

        var take = ReadTake(arguments);

        return await dataSource.GetOverdueDebtsAsync(
            businessId,
            take,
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
        ValidateArguments(
            arguments,
            "fromDate",
            "toDate");

        var fromDate = ReadDate(arguments, "fromDate");
        var toDate = ReadDate(arguments, "toDate");

        ValidateDateRange(fromDate, toDate);

        return await dataSource.GetCashFlowSummaryAsync(
            businessId,
            fromDate,
            toDate,
            cancellationToken);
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
        // Missing properties and explicit JSON null both mean no date filter.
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
