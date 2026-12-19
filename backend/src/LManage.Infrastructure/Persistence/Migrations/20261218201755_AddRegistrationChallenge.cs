using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace LManage.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddRegistrationChallenge : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "RegistrationChallenges",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Email = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: false),
                    NormalizedEmail = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: false),
                    VerificationCodeHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                    VerificationCodeExpiresAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    VerificationAttempts = table.Column<int>(type: "int", nullable: false),
                    EmailVerifiedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    RegistrationCodeHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                    RegistrationCodeExpiresAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    RegistrationAttempts = table.Column<int>(type: "int", nullable: false),
                    ConsumedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    LastCodeSentAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    VerificationCodeSentAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    RegistrationCodeSentAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RegistrationChallenges", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_RegistrationChallenges_NormalizedEmail",
                table: "RegistrationChallenges",
                column: "NormalizedEmail",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_RegistrationChallenges_RegistrationCodeExpiresAtUtc",
                table: "RegistrationChallenges",
                column: "RegistrationCodeExpiresAtUtc");

            migrationBuilder.CreateIndex(
                name: "IX_RegistrationChallenges_VerificationCodeExpiresAtUtc",
                table: "RegistrationChallenges",
                column: "VerificationCodeExpiresAtUtc");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "RegistrationChallenges");
        }
    }
}
