using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace LManage.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class SimplifyRegistrationVerification : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_RegistrationChallenges_RegistrationCodeExpiresAtUtc",
                table: "RegistrationChallenges");

            migrationBuilder.DropColumn(
                name: "LastCodeSentAtUtc",
                table: "RegistrationChallenges");

            migrationBuilder.DropColumn(
                name: "RegistrationAttempts",
                table: "RegistrationChallenges");

            migrationBuilder.DropColumn(
                name: "RegistrationCodeExpiresAtUtc",
                table: "RegistrationChallenges");

            migrationBuilder.RenameColumn(
                name: "RegistrationCodeSentAtUtc",
                table: "RegistrationChallenges",
                newName: "RegistrationTokenExpiresAtUtc");

            migrationBuilder.RenameColumn(
                name: "RegistrationCodeHash",
                table: "RegistrationChallenges",
                newName: "RegistrationTokenHash");

            migrationBuilder.CreateIndex(
                name: "IX_RegistrationChallenges_RegistrationTokenExpiresAtUtc",
                table: "RegistrationChallenges",
                column: "RegistrationTokenExpiresAtUtc");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_RegistrationChallenges_RegistrationTokenExpiresAtUtc",
                table: "RegistrationChallenges");

            migrationBuilder.RenameColumn(
                name: "RegistrationTokenHash",
                table: "RegistrationChallenges",
                newName: "RegistrationCodeHash");

            migrationBuilder.RenameColumn(
                name: "RegistrationTokenExpiresAtUtc",
                table: "RegistrationChallenges",
                newName: "RegistrationCodeSentAtUtc");

            migrationBuilder.AddColumn<DateTime>(
                name: "LastCodeSentAtUtc",
                table: "RegistrationChallenges",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "RegistrationAttempts",
                table: "RegistrationChallenges",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<DateTime>(
                name: "RegistrationCodeExpiresAtUtc",
                table: "RegistrationChallenges",
                type: "datetime2",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_RegistrationChallenges_RegistrationCodeExpiresAtUtc",
                table: "RegistrationChallenges",
                column: "RegistrationCodeExpiresAtUtc");
        }
    }
}
