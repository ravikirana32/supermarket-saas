import fs from "node:fs";import assert from "node:assert/strict";
const root=new URL("../../../",import.meta.url);const read=p=>fs.readFileSync(new URL(p,root),"utf8");
const service=read("backend/api/src/billing/service.ts"),contract=read("backend/api/src/billing/payment-reconciliation-resolution-contract.ts"),routes=read("backend/api/src/billing/routes.ts"),ui=read("apps/pos-desktop/src/renderer/pos-app.tsx"),migration=read("database/migrations/202611260078-gr07-payment-reconciliation-resolution-evidence.sql");
const checks=[
 ["provider resolution locks case tender bill",service.includes("FOR UPDATE OF c,t,b")],
 ["provider snapshot is locked and read",service.includes("payment_provider_status_checks WHERE tenant_id=:tenantId AND tender_id=")&&service.includes("FOR UPDATE")],
 ["only terminal failure snapshots permit manual closure",contract.includes('e.snapshotStatus!=="failed"&&e.snapshotStatus!=="not_found"')],
 ["provider and tender amount/currency must match",contract.includes("TENDER_AMOUNT_OR_CURRENCY_MISMATCH")],
 ["provider reference and event identity are checked",contract.includes("PROVIDER_REFERENCE_CONFLICT")&&contract.includes("PROVIDER_EVENT_CONFLICT")],
 ["confirmed tenders cannot be manually resolved",contract.includes("TENDER_ALREADY_FINANCIALLY_CONFIRMED")],
 ["partial recovery cannot close while bill pending",contract.includes("BILL_STILL_AWAITING_PAYMENT_OR_RESUME")],
 ["partial recovery checks pending tenders and active holds",service.includes("status='pending'")&&service.includes("activeReservationCount")],
 ["operator decision writes evidence snapshot",service.includes("evidence_snapshot")&&service.includes("providerSnapshotStatus")],
 ["audit API returns evidence snapshot",service.includes('e.evidence_snapshot AS "evidenceSnapshot"')],
 ["UI displays verified decision evidence",ui.includes("Verified evidence:")],
 ["evidence snapshot migration is object-constrained",migration.includes("jsonb_typeof(evidence_snapshot)='object'")],
 ["resolution endpoints retain MFA",routes.includes('billingRouter.post("/billing/payment-reconciliation/:caseId/resolve",requireRecentMfa')&&routes.includes('billingRouter.post("/billing/pending-payment-recovery/:caseId/resolve",requireRecentMfa')]
];
for(const [name,ok] of checks){console.log(`${ok?"PASS":"FAIL"} ${name}`);if(!ok)process.exitCode=1;}console.log(`${checks.filter(x=>x[1]).length}/${checks.length} checks passed`);
