using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace LManage.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddAiTransactionDrafts : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "AiTransactionBatches",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    BusinessId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ConversationId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Status = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    ExpiresAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    ConfirmedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    ConfirmedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    CancelledAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AiTransactionBatches", x => x.Id);
                    table.ForeignKey(
                        name: "FK_AiTransactionBatches_AiConversations_ConversationId",
                        column: x => x.ConversationId,
                        principalTable: "AiConversations",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_AiTransactionBatches_Businesses_BusinessId",
                        column: x => x.BusinessId,
                        principalTable: "Businesses",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "AiTransactionDraftItems",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    BatchId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    BusinessId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Direction = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    CustomerId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    SupplierId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    CounterpartyNameSnapshot = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    Amount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    Description = table.Column<string>(type: "nvarchar(250)", maxLength: 250, nullable: false),
                    TransactionDateUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    DueDateUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    DebtTransactionId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AiTransactionDraftItems", x => x.Id);
                    table.CheckConstraint("CK_AiTransactionDraftItems_Amount_Positive", "[Amount] > 0");
                    table.CheckConstraint("CK_AiTransactionDraftItems_Counterparty", "([Direction] = 'Receivable' AND [CustomerId] IS NOT NULL AND [SupplierId] IS NULL) OR ([Direction] = 'Payable' AND [SupplierId] IS NOT NULL AND [CustomerId] IS NULL)");
                    table.ForeignKey(
                        name: "FK_AiTransactionDraftItems_AiTransactionBatches_BatchId",
                        column: x => x.BatchId,
                        principalTable: "AiTransactionBatches",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_AiTransactionDraftItems_Customers_CustomerId",
                        column: x => x.CustomerId,
                        principalTable: "Customers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_AiTransactionDraftItems_DebtTransactions_DebtTransactionId",
                        column: x => x.DebtTransactionId,
                        principalTable: "DebtTransactions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_AiTransactionDraftItems_Suppliers_SupplierId",
                        column: x => x.SupplierId,
                        principalTable: "Suppliers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_AiTransactionBatches_BusinessId_ConversationId",
                table: "AiTransactionBatches",
                columns: new[] { "BusinessId", "ConversationId" });

            migrationBuilder.CreateIndex(
                name: "IX_AiTransactionBatches_BusinessId_UserId_Status_ExpiresAtUtc",
                table: "AiTransactionBatches",
                columns: new[] { "BusinessId", "UserId", "Status", "ExpiresAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_AiTransactionBatches_ConversationId",
                table: "AiTransactionBatches",
                column: "ConversationId");

            migrationBuilder.CreateIndex(
                name: "IX_AiTransactionDraftItems_BatchId",
                table: "AiTransactionDraftItems",
                column: "BatchId");

            migrationBuilder.CreateIndex(
                name: "IX_AiTransactionDraftItems_BusinessId_BatchId",
                table: "AiTransactionDraftItems",
                columns: new[] { "BusinessId", "BatchId" });

            migrationBuilder.CreateIndex(
                name: "IX_AiTransactionDraftItems_CustomerId",
                table: "AiTransactionDraftItems",
                column: "CustomerId");

            migrationBuilder.CreateIndex(
                name: "IX_AiTransactionDraftItems_DebtTransactionId",
                table: "AiTransactionDraftItems",
                column: "DebtTransactionId",
                unique: true,
                filter: "[DebtTransactionId] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_AiTransactionDraftItems_SupplierId",
                table: "AiTransactionDraftItems",
                column: "SupplierId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "AiTransactionDraftItems");

            migrationBuilder.DropTable(
                name: "AiTransactionBatches");
        }
    }
}
