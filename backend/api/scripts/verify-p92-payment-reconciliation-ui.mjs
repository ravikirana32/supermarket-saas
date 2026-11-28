import fs from "node:fs";
import assert from "node:assert/strict";
const root=new URL("../../../",import.meta.url);
const read=p=>fs.readFileSync(new URL(p,root),"utf8");
const routes=read("backend/api/src/billing/routes.ts");
const service=read("backend/api/src/billing/service.ts");
const ui=read("apps/pos-desktop/src/renderer/pos-app.tsx");
const css=read("apps/pos-desktop/src/renderer/style.css");
const checks=[
 ["provider queue permission",routes.includes('billingRouter.get("/billing/payment-reconciliation",requireTenantPermission("billing.payment.reconcile")')],
 ["partial recovery queue permission",routes.includes('billingRouter.get("/billing/pending-payment-recovery",requireTenantPermission("billing.payment.reconcile")')],
 ["provider cases include bill and tender evidence",service.includes('ps.status AS "providerSnapshotStatus"')&&service.includes('t.status AS "tenderStatus"')],
 ["partial recovery includes bill context",service.includes('b.bill_number AS "billNumber"')&&service.includes('b.total_minor::text AS "totalMinor"')],
 ["UI exposes status filtering",ui.includes('value={reconciliationFilter}')&&ui.includes('<option value="all">All statuses</option>')],
 ["UI exposes provider resolution actions",ui.includes('resolveProviderCapture(c.id,"resolved")')&&ui.includes('resolveProviderCapture(c.id,"rejected")')],
 ["UI exposes recovery resume and decisions",ui.includes('resumePartialRecovery(c.id)')&&ui.includes('resolvePartialRecovery(c.id,"rejected")')],
 ["UI displays audit events",ui.includes('loadReconciliationEvents("provider_capture",c.id)')&&ui.includes('event.actorUserId')],
 ["resolution notes are validated client side",ui.includes('note.length<5')],
 ["backend retains MFA on resolution endpoints",routes.includes('billingRouter.post("/billing/payment-reconciliation/:caseId/resolve",requireRecentMfa')&&routes.includes('billingRouter.post("/billing/pending-payment-recovery/:caseId/resume",requireRecentMfa')],
 ["UI status and audit styles exist",css.includes('.status-open')&&css.includes('.audit-event')]
];
for(const [name,ok] of checks){console.log(`${ok?"PASS":"FAIL"} ${name}`);if(!ok)process.exitCode=1;}
console.log(`${checks.filter(x=>x[1]).length}/${checks.length} checks passed`);
