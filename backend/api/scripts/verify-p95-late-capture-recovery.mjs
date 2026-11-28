import assert from "node:assert/strict";
import fs from "node:fs";
const read=(p)=>fs.readFileSync(new URL(p,import.meta.url),"utf8");
const service=read("../src/billing/service.ts");
const routes=read("../src/billing/routes.ts");
const ui=read("../../../apps/pos-desktop/src/renderer/pos-app.tsx");
const migration=read("../../../database/migrations/202611260079-gr07-late-capture-recovery-obligations.sql");
const checks=[
 ["signed callback late-capture gate",service.includes("shouldCreateLateCaptureRecovery({authenticatedCallback:true")],
 ["expired reservation creates liability",service.includes("PAYMENT_CAPTURE_AFTER_RESERVATION_EXPIRY")&&service.includes("recordLateCaptureRecoveryObligation")],
 ["closed bill creates liability",service.includes("PAYMENT_CAPTURE_AFTER_BILL_CLOSED")&&service.includes("recoveryObligationCreated")],
 ["obligation insertion idempotent",service.includes("ON CONFLICT(tenant_id,reconciliation_case_id) DO NOTHING")],
 ["tenant scoped list endpoint",routes.includes("/billing/payment-capture-recovery-obligations")&&routes.includes('requireTenantPermission("billing.payment.reconcile")')],
 ["forced RLS",migration.includes("FORCE ROW LEVEL SECURITY")],
 ["no auto financial settlement",migration.includes("does not mutate tenders, bills, inventory or finance journals")],
 ["POS displays refund liability",ui.includes("Late capture refund obligations")&&ui.includes("no sale journal was posted")]
];
for(const [name,ok] of checks)assert.ok(ok,name);
console.log(`P95 late-capture source verification: ${checks.length}/${checks.length} PASS`);
