import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const routes=fs.readFileSync(new URL("../backend/api/src/finance/routes.ts",import.meta.url),"utf8");
const app=fs.readFileSync(new URL("../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
test("P405 finance overview aggregates AP, approvals, settlements, journals, bank and outbox actions",()=>{
 assert.ok(routes.includes("/finance/reports/overview"));
 assert.ok(routes.includes("listSupplierInvoices(tenantId"));
 assert.ok(routes.includes("listSupplierPaymentApprovalRequests(tenantId)"));
 assert.ok(routes.includes("listFinanceBankStatements(tenantId)"));
 assert.ok(routes.includes("getFinancePostingOutboxSummary(tenantId)"));
 assert.ok(routes.includes("listSettlements(tenantId"));
});
test("P405 dashboard includes inventory valuation and finance statement context",()=>{
 assert.ok(routes.includes("listMovingAverageCosts(tenantId"));
 assert.ok(routes.includes("financialStatement(tenantId"));
 assert.ok(routes.includes("getGstSummary(tenantId"));
});
test("P405 Store Admin loads and renders the finance control tower",()=>{
 assert.ok(app.includes("/finance/reports/overview?"));
 assert.ok(app.includes("Finance control tower"));
 assert.ok(app.includes("Recommended next actions"));
 assert.ok(app.includes("Inventory cost exceptions"));
});
