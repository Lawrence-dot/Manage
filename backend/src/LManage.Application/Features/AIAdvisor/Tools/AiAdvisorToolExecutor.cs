
using System.Globalization;
using System.Text.Json.Nodes;

namespace LManage.Application.Features.AiAdvisor.Tools;

public sealed class AiAdvisorToolExecutor
{
    private readonly IAiAdvisorToolDataSource _dataSource;

    public AiAdvisorToolExecutor(IAiAdvisorToolDataSource dataSource)
    {
        _dataSource = dataSource;
    }

    public IReadOnlyList<JsonObject> GetToolDefinitions()
    {
        return
        [
            CreateTool(
                "get_financial_summary",
                "Get the authenticated business's current financial summary, including outstanding receivables, payables, and financial activity. Optionally filter activity by date.",
                new JsonObject
                {
                    ["fromDate"] = DateProperty(),
                    ["toDate"] = DateProperty()
                },
                []),

            CreateTool(
                "get_top_debtors",
                "Get customers ranked by their total outstanding receivable debt.",
                new JsonObject
                {
                    ["take"] = IntegerProperty(1, 10)
                },
                []),

            CreateTool(
                "get_overdue_debts",
                "Get debts that are past their due dates and still have an outstanding balance.",
                new JsonObject
                {
                    ["take"] = IntegerProperty(1, 10)
                },
                []),

            CreateTool(
                "get_customer_debt_details",
                "Get a customer's outstanding debts, adjustments, and repayment history by customer name.",
                new JsonObject
                {
                    ["customerName"] = new JsonObject
                    {
                        ["type"] = "string",
                        ["description"] = "The customer's full or exact name.",
                        ["minLength"] = 1,
                        ["maxLength"] = 100
                    }
                },
                ["customerName"]),

            CreateTool(
                "get_cash_flow_summary",
                "Get recorded receivable credit, payable credit, customer repayments, and supplier repayments over an optional date range.",
                new JsonObject
                {
                    ["fromDate"] = DateProperty(),
                    ["toDate"] = DateProperty()
                },
                [])
        ];
    }

    public async Task<object?> ExecuteAsync(
        string toolName,
        JsonObject arguments,
        Guid businessId,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(arguments);

        if (businessId == Guid.Empty)
        {
            throw new UnauthorizedAccessException(
                "A valid business context is required.");
        }

        cancellationToken.ThrowIfCancellationRequested();

        ValidateArguments(toolName, arguments);

        return toolName switch
        {
            "get_financial_summary" =>
                await _dataSource.GetFinancialSummaryAsync(
                    businessId,
                    ReadDate(arguments, "fromDate"),
                    ReadDate(arguments, "toDate"),
                    cancellationToken),

            "get_top_debtors" =>
                await _dataSource.GetTopDebtorsAsync(
                    businessId,
                    ReadTake(arguments),
                    cancellationToken),

            "get_overdue_debts" =>
                await _dataSource.GetOverdueDebtsAsync(
                    businessId,
                    ReadTake(arguments),
                    cancellationToken),

            "get_customer_debt_details" =>
                await _dataSource.GetCustomerDebtDetailsAsync(
                    businessId,
                    ReadRequiredString(arguments, "customerName"),
                    cancellationToken),

            "get_cash_flow_summary" =>
                await _dataSource.GetCashFlowSummaryAsync(
                    businessId,
                    ReadDate(arguments, "fromDate"),
                    ReadDate(arguments, "toDate"),
                    cancellationToken),

            _ => throw new InvalidOperationException(
                $"Unsupported AI tool: {toolName}")
        };
    }

    // ---------------------------------------------------------
    // TOOL DEFINITIONS
    // ---------------------------------------------------------

    private static JsonObject CreateTool(
        string name,
        string description,
        JsonObject properties,
        string[] required)
    {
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
                    ["required"] = new JsonArray(
                        required
                            .Select(x => (JsonNode?)JsonValue.Create(x))
                            .ToArray()),
                    ["additionalProperties"] = false
                }
            }
        };
    }

    private static JsonObject DateProperty()
    {
        return new JsonObject
        {
            ["type"] = "string",
            ["format"] = "date",
            ["description"] = "Optional date in YYYY-MM-DD format."
        };
    }

    private static JsonObject IntegerProperty(
        int minimum,
        int maximum)
    {
        return new JsonObject
        {
            ["type"] = "integer",
            ["minimum"] = minimum,
            ["maximum"] = maximum,
            ["description"] = $"Number of records to return ({minimum}-{maximum})."
        };
    }

    // ---------------------------------------------------------
    // ARGUMENT VALIDATION
    // ---------------------------------------------------------

    private static void ValidateArguments(
        string toolName,
        JsonObject arguments)
    {
        string[] allowedArguments = toolName switch
        {
            "get_financial_summary" =>
                ["fromDate", "toDate"],

            "get_top_debtors" =>
                ["take"],

            "get_overdue_debts" =>
                ["take"],

            "get_customer_debt_details" =>
                ["customerName"],

            "get_cash_flow_summary" =>
                ["fromDate", "toDate"],

            _ => throw new InvalidOperationException(
                $"Unsupported AI tool: {toolName}")
        };

        var unexpectedArguments = arguments
            .Select(x => x.Key)
            .Where(key => !allowedArguments.Contains(
                key, StringComparer.Ordinal))
            .ToList();

        if (unexpectedArguments.Count > 0)
        {
            throw new ArgumentException(
                $"Unexpected argument(s): {string.Join(", ", unexpectedArguments)}.");
        }

        if (toolName is "get_financial_summary" or "get_cash_flow_summary")
        {
            var fromDate = ReadDate(arguments, "fromDate");
            var toDate = ReadDate(arguments, "toDate");

            if (fromDate.HasValue &&
                toDate.HasValue &&
                fromDate.Value > toDate.Value)
            {
                throw new ArgumentException(
                    "fromDate cannot be later than toDate.");
            }
        }
    }

    private static int ReadTake(JsonObject arguments)
    {
        if (arguments["take"] is null)
            return 5;

        if (!int.TryParse(
            arguments["take"]!.ToString(),
            NumberStyles.Integer,
            CultureInfo.InvariantCulture,
            out var take) ||
            take is < 1 or > 10)
        {
            throw new ArgumentException(
                "The take value must be between 1 and 10.");
        }

        return take;
    }

    private static string ReadRequiredString(
        JsonObject arguments,
        string key)
    {
        var value = arguments[key]?.GetValue<string>()?.Trim();

        if (string.IsNullOrWhiteSpace(value) || value.Length > 100)
        {
            throw new ArgumentException(
                $"A valid {key} is required.");
        }

        return value;
    }

    private static DateOnly? ReadDate(
        JsonObject arguments,
        string key)
    {
        var value = arguments[key]?.GetValue<string>();

        if (string.IsNullOrWhiteSpace(value))
            return null;

        if (!DateOnly.TryParseExact(
            value,
            "yyyy-MM-dd",
            CultureInfo.InvariantCulture,
            DateTimeStyles.None,
            out var date))
        {
            throw new ArgumentException(
                $"{key} must use YYYY-MM-DD format.");
        }

        return date;
    }
}
