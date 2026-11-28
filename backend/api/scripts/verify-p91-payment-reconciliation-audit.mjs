import fs from "node:fs";
import assert from "node:assert/strict";
const root=new URL("../",import.meta.url);
const service=fs.readFileSync(new URL("src/billing/service.ts",root),"utf8");
const routes=fs.readFileSync(new URL("src/billing/routes.ts",root),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202611260077-gr07-payment-reconciliation-audit-history.sql",import.meta.url),"utf8");
const checks=[
 ["provider resolution appends audit event in transaction",service.includes("case_type,case_id,action,outcome,note,reference,actor_user_id")&&service.includes("'provider_capture',:caseId,'operator_resolution'")],
 ["partial recovery resolution appends audit event",service.includes("'partial_payment_recovery',:caseId,'operator_resolution'")],
 ["reservation resume appends audit event",service.includes("'resume_reservations','resolved'")],
 ["history query is tenant scoped",service.includes("FROM billing.payment_reconciliation_case_events e WHERE e.tenant_id=:tenantId")],
 ["history endpoint requires reconciliation permission",routes.includes("/billing/payment-reconciliation/events")&&routes.includes("requireTenantPermission(\"billing.payment.reconcile\")")],
 ["audit table forces tenant RLS",migration.includes("ENABLE ROW LEVEL SECURITY")&&migration.includes("FORCE ROW LEVEL SECURITY")],
 ["audit table has append-only trigger",migration.includes("BEFORE UPDATE OR DELETE")&&migration.includes("payment_reconciliation_case_events_are_append_only")],
 ["audit records actor and timestamp",migration.includes("actor_user_id UUID")&&migration.includes("created_at TIMESTAMPTZ")],
 ["audit query has bounded page size",service.includes("Math.min(input.limit??100,250)")]
];
for(const [name,ok] of checks){assert.ok(ok,name);console.log(`PASS ${name}`)}
console.log(`${checks.length}/${checks.length} P91 payment reconciliation audit checks passed`);
