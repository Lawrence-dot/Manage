using System.Text.RegularExpressions;

namespace LManage.API.Helpers;

public static class PhoneNumberNormalizer
{
    private static readonly Regex Separators = new(@"[\s().-]", RegexOptions.Compiled);
    private static readonly Regex E164 = new(@"^\+[1-9]\d{7,14}$", RegexOptions.Compiled);

    public static bool TryNormalize(string? input, out string normalized)
    {
        normalized = string.Empty;

        if (string.IsNullOrWhiteSpace(input))
            return false;

        var value = Separators.Replace(input.Trim(), string.Empty);

        if (value.StartsWith("00", StringComparison.Ordinal))
            value = "+" + value[2..];

        if (value.StartsWith("+234", StringComparison.Ordinal))
        {
            value = "+234" + value[4..];
        }
        else if (value.StartsWith("234", StringComparison.Ordinal) && value.Length == 13)
        {
            value = "+" + value;
        }
        else if (value.StartsWith('0') && value.Length == 11 && value.All(char.IsDigit))
        {
            value = "+234" + value[1..];
        }
        else if (value.Length == 10 && value.All(char.IsDigit))
        {
            value = "+234" + value;
        }

        if (!E164.IsMatch(value))
            return false;

        normalized = value;
        return true;
    }
}
