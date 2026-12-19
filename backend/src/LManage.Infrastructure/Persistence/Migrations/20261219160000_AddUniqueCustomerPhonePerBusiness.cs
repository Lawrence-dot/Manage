using LManage.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace LManage.Infrastructure.Persistence.Migrations;

[DbContext(typeof(LManageDbContext))]
[Migration("20261219160000_AddUniqueCustomerPhonePerBusiness")]
public sealed class AddUniqueCustomerPhonePerBusiness : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("""
            UPDATE Customers
            SET PhoneNumber = NULL
            WHERE PhoneNumber IS NOT NULL
              AND LTRIM(RTRIM(PhoneNumber)) = '';
            """);

        migrationBuilder.Sql("""
            UPDATE customer
            SET PhoneNumber = CASE
                WHEN LEN(phone.CleanedPhone) = 11
                     AND LEFT(phone.CleanedPhone, 1) = '0'
                     AND phone.CleanedPhone NOT LIKE '%[^0-9]%'
                    THEN '+234' + SUBSTRING(phone.CleanedPhone, 2, 10)
                WHEN LEN(phone.CleanedPhone) = 13
                     AND LEFT(phone.CleanedPhone, 3) = '234'
                     AND phone.CleanedPhone NOT LIKE '%[^0-9]%'
                    THEN '+' + phone.CleanedPhone
                WHEN LEN(phone.CleanedPhone) = 10
                     AND phone.CleanedPhone NOT LIKE '%[^0-9]%'
                    THEN '+234' + phone.CleanedPhone
                WHEN LEFT(phone.CleanedPhone, 2) = '00'
                    THEN '+' + SUBSTRING(phone.CleanedPhone, 3, 30)
                ELSE phone.CleanedPhone
            END
            FROM Customers AS customer
            CROSS APPLY
            (
                SELECT REPLACE(
                    REPLACE(
                        REPLACE(
                            REPLACE(
                                REPLACE(LTRIM(RTRIM(customer.PhoneNumber)), ' ', ''),
                            '-', ''),
                        '(', ''),
                    ')', ''),
                '.', '') AS CleanedPhone
            ) AS phone
            WHERE customer.PhoneNumber IS NOT NULL
              AND LTRIM(RTRIM(customer.PhoneNumber)) <> '';
            """);

        migrationBuilder.CreateIndex(
            name: "IX_Customers_BusinessId_PhoneNumber",
            table: "Customers",
            columns: new[] { "BusinessId", "PhoneNumber" },
            unique: true,
            filter: "[PhoneNumber] IS NOT NULL");
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropIndex(
            name: "IX_Customers_BusinessId_PhoneNumber",
            table: "Customers");
    }
}
