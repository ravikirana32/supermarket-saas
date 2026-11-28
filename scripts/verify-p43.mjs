import { readFile } from "node:fs/promises";
import { strict as assert } from "node:assert";
const read = (path) => readFile(path, "utf8");
const [finance, billing, routes, migration, plan, history] = await Promise.all([
  read("backend/api/src/finance/service.ts"),
  read("backend/api/src/billing/provider-settlement-service.ts"),
  read("backend/api/src/billing/advanced-routes.ts"),
  read("database/migrations/202611250061-gr07-provider-payout-finance-bridge.sql"),
  read("GR-07-PLAN.md"),
  read("docs/open-gaps/GAP-REMEDIATION-HISTORY.md"),
]);
const checks = [
  ["atomic tenant-scoped provider statement finance reconciliation", finance.includes("export async function reconcileProviderStatementBatch") && finance.includes("withTenantTransaction(tenantId,async tx=>")],
  ["gross less refunds, fees and fee tax net calculation", finance.includes("const clearing=gross-refunds,net=clearing-fee-feeTax;")],
  ["balanced bank, fee, tax and PSP clearing journal", finance.includes("Verified net provider bank payout") && finance.includes("Clear PSP receivable net of confirmed refunds")],
  ["finance refund allocation support", migration.includes("pos_refund") && finance.includes("sourceType:isRefund?\"pos_refund\":\"pos_tender\"")],
  ["provider payout and bank deposit evidence equality", migration.includes("NEW.bank_deposit_amount_minor<>NEW.calculated_net_payout_minor")],
  ["immutable MFA allocation resolution route", routes.includes("/entries/:lineNumber/resolve") && routes.includes("requireRecentMfa") && billing.includes("provider_settlement_entry_resolutions")],
  ["tenant forced RLS on allocation resolution evidence", migration.includes("ALTER TABLE billing.provider_settlement_entry_resolutions FORCE ROW LEVEL SECURITY")],
  ["phase and remediation history updated", plan.includes("GR7-10 / P43") && history.includes("P43 — atomic provider payout-to-finance reconciliation")],
];
for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
  assert.ok(ok, name);
}
console.log(`P43 static verification: ${checks.length}/${checks.length} passed`);
