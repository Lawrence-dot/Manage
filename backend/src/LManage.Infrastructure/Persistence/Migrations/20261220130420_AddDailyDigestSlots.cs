using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace LManage.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddDailyDigestSlots : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_daily_digest_deliveries_UserId_LocalDate",
                table: "daily_digest_deliveries");

            migrationBuilder.AddColumn<string>(
                name: "DeliverySlot",
                table: "daily_digest_deliveries",
                type: "nvarchar(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "");

            migrationBuilder.CreateIndex(
                name: "IX_daily_digest_deliveries_UserId_LocalDate_DeliverySlot",
                table: "daily_digest_deliveries",
                columns: new[] { "UserId", "LocalDate", "DeliverySlot" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_daily_digest_deliveries_UserId_LocalDate_DeliverySlot",
                table: "daily_digest_deliveries");

            migrationBuilder.DropColumn(
                name: "DeliverySlot",
                table: "daily_digest_deliveries");

            migrationBuilder.CreateIndex(
                name: "IX_daily_digest_deliveries_UserId_LocalDate",
                table: "daily_digest_deliveries",
                columns: new[] { "UserId", "LocalDate" },
                unique: true);
        }
    }
}
