
using System.Globalization;
using System.Reflection;
using LManage.Domain.Entities;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace LManage.API.Services;

public static class LManagePdfService
{
    static LManagePdfService()
    {
        QuestPDF.Settings.License = LicenseType.Community;
    }

    public static byte[] Generate<T>(
        string title,
        Business business,
        DateTime? fromUtc,
        DateTime? toUtc,
        string summary,
        IReadOnlyList<T> rows)
    {
        var properties = typeof(T)
            .GetProperties(BindingFlags.Public | BindingFlags.Instance)
            .Where(x => x.CanRead)
            .ToList();

        return Document.Create(document =>
        {
            document.Page(page =>
            {
                page.Size(PageSizes.A4.Landscape());
                page.Margin(28);
                page.PageColor(Colors.White);

                page.DefaultTextStyle(style =>
                    style.FontFamily("Lato").FontSize(8));

                page.Header().Column(column =>
                {
                    column.Spacing(4);

                    column.Item()
                        .Text("LManage")
                        .FontFamily("Lato")
                        .FontSize(11)
                        .Bold()
                        .FontColor(Colors.Blue.Darken2);

                    column.Item()
                        .Text(title)
                        .FontFamily("Lato")
                        .FontSize(19)
                        .Bold();

                    column.Item()
                        .Text(business.Name)
                        .FontFamily("Lato")
                        .FontSize(10)
                        .SemiBold();

                    if (!string.IsNullOrWhiteSpace(business.Address))
                    {
                        column.Item().Text(business.Address);
                    }

                    if (!string.IsNullOrWhiteSpace(business.PhoneNumber))
                    {
                        column.Item().Text(business.PhoneNumber);
                    }

                    column.Item()
                        .Text($"Currency: {business.CurrencyCode}")
                        .FontSize(8);

                    column.Item()
                        .Text(
                            $"Period: {FormatDate(fromUtc)} to {FormatDate(toUtc)}")
                        .FontSize(8);

                    column.Item()
                        .Text($"Generated: {DateTime.UtcNow:dd MMM yyyy HH:mm} UTC")
                        .FontSize(8);

                    column.Item()
                        .PaddingTop(5)
                        .LineHorizontal(1)
                        .LineColor(Colors.Grey.Lighten2);
                });

                page.Content().PaddingVertical(12).Column(column =>
                {
                    column.Spacing(10);

                    column.Item()
                        .Background(Colors.Grey.Lighten4)
                        .Padding(10)
                        .Text(summary)
                        .FontSize(9);

                    if (rows.Count == 0)
                    {
                        column.Item()
                            .PaddingVertical(25)
                            .AlignCenter()
                            .Text("No records found for the selected filters.")
                            .FontSize(10);
                    }
                    else
                    {
                        column.Item().Table(table =>
                        {
                            table.ColumnsDefinition(columns =>
                            {
                                foreach (var _ in properties)
                                {
                                    columns.RelativeColumn();
                                }
                            });

                            table.Header(header =>
                            {
                                foreach (var property in properties)
                                {
                                    header.Cell()
                                        .Element(HeaderCell)
                                        .Text(property.Name)
                                        .FontColor(Colors.White)
                                        .Bold();
                                }
                            });

                            foreach (var row in rows)
                            {
                                foreach (var property in properties)
                                {
                                    var value = property.GetValue(row);

                                    table.Cell()
                                        .Element(BodyCell)
                                        .Text(FormatValue(value));
                                }
                            }
                        });
                    }
                });

                page.Footer()
                    .PaddingTop(8)
                    .BorderTop(1)
                    .BorderColor(Colors.Grey.Lighten2)
                    .AlignCenter()
                    .Text(text =>
                    {
                        text.Span("LManage | Confidential | Page ");
                        text.CurrentPageNumber();
                        text.Span(" of ");
                        text.TotalPages();
                    });
            });
        }).GeneratePdf();
    }

    private static IContainer HeaderCell(IContainer container)
    {
        return container
            .Background(Colors.Blue.Darken2)
            .Padding(5)
            .Border(0.5f)
            .BorderColor(Colors.Grey.Lighten2);
    }

    private static IContainer BodyCell(IContainer container)
    {
        return container
            .Padding(5)
            .BorderBottom(0.5f)
            .BorderColor(Colors.Grey.Lighten2);
    }

    private static string FormatDate(DateTime? date)
    {
        return date.HasValue
            ? date.Value.ToString("dd MMM yyyy HH:mm", CultureInfo.InvariantCulture) + " UTC"
            : "All time";
    }

    private static string FormatValue(object? value)
    {
        return value switch
        {
            null => "-",
            DateTime date => date.ToString("dd MMM yyyy HH:mm", CultureInfo.InvariantCulture) + " UTC",
            decimal amount => amount.ToString("N2", CultureInfo.InvariantCulture),
            double number => number.ToString("N2", CultureInfo.InvariantCulture),
            float number => number.ToString("N2", CultureInfo.InvariantCulture),
            _ => Convert.ToString(value, CultureInfo.InvariantCulture) ?? "-"
        };
    }
}
