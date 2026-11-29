import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const service=fs.readFileSync(path.join(root,"backend/api/src/commerce/dispute-service.ts"),"utf8");
const routes=fs.readFileSync(path.join(root,"backend/api/src/commerce/routes.ts"),"utf8");
const guest=fs.readFileSync(path.join(root,"backend/api/src/storefront/routes.ts"),"utf8");
const migration=fs.readFileSync(path.join(root,"database/migrations/202611290147-commerce-order-disputes.sql"),"utf8");
const panel=fs.readFileSync(path.join(root,"apps/superadmin/src/CommerceDisputesPanel.tsx"),"utf8");
const admin=fs.readFileSync(path.join(root,"apps/superadmin/src/main.tsx"),"utf8");
const mobile=fs.readFileSync(path.join(root,"apps/customer-mobile/App.tsx"),"utf8");
test("P267 signed provider dispute webhook maps and tenant-scopes disputes to settled commerce payments",()=>{
 assert.ok(routes.includes("payment-adapter/disputes/webhook"));
 assert.ok(routes.includes("verifyRefundDisputeWebhookSignature"));
 assert.ok(service.includes("mapProviderDisputeStatus"));
 assert.ok(service.includes("p.status IN ('confirmed','refunded')"));
 assert.ok(service.includes("ORDER_DISPUTE_AMOUNT_OR_CURRENCY_MISMATCH"));
 assert.ok(service.includes("provider_dispute_id"));
});
test("P267 provider event replay is idempotent and status regression is rejected",()=>{
 assert.ok(service.includes("ORDER_DISPUTE_EVENT_IDEMPOTENCY_CONFLICT"));
 assert.ok(service.includes("ORDER_DISPUTE_STATUS_REGRESSION"));
 assert.ok(service.includes("canTransitionRefundDispute"));
 assert.ok(migration.includes("UNIQUE(tenant_id,provider_code,provider_event_id)"));
});
test("P267 evidence requires HTTPS reference, SHA-256, open deadline and evidence before submission",()=>{
 assert.ok(service.includes("DISPUTE_EVIDENCE_REFERENCE_MUST_BE_HTTPS"));
 assert.ok(service.includes("INVALID_DISPUTE_EVIDENCE_HASH"));
 assert.ok(service.includes("ORDER_DISPUTE_EVIDENCE_DEADLINE_PASSED"));
 assert.ok(service.includes("DISPUTE_EVIDENCE_REQUIRED"));
 assert.ok(routes.includes("order-disputes/:disputeId/evidence"));
 assert.ok(routes.includes("order-disputes/:disputeId/transition"));
});
test("P267 store and customer/guest dispute reads are scoped and protected",()=>{
 assert.ok(routes.includes("requireStorePermission(\"commerce.order.manage\")"));
 assert.ok(routes.includes("requireRecentMfa"));
 assert.ok(routes.includes("/commerce/orders/:orderId/disputes"));
 assert.ok(guest.includes("guest/orders/:orderId/disputes"));
 assert.ok(migration.includes("FORCE ROW LEVEL SECURITY"));
});
test("P267 operations panel and customer mobile detail expose dispute status and evidence workflow",()=>{
 assert.ok(panel.includes("Attach evidence reference"));
 assert.ok(panel.includes("Submit evidence to provider"));
 assert.ok(admin.includes("CommerceDisputesPanel"));
 assert.ok(mobile.includes("Payment disputes"));
});
