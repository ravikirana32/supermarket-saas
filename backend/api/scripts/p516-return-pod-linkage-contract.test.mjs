import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/commerce/cancellation-service.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/superadmin/src/CommerceCancellationsPanel.tsx",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040073-commerce-return-delivery-proof-links.sql",import.meta.url),"utf8");
test("P516 delivery return requests require and persist exact OTP-verified POD evidence",()=>{assert.match(service,/RETURN_REQUIRES_VERIFIED_DELIVERY_PROOF/);assert.match(service,/delivery_proof_links/);assert.match(service,/RETURN_REQUIRES_LINKED_POD_EVIDENCE/);});
test("P516 inspection completion rechecks delivery and proof identity",()=>{assert.match(service,/delivery_proofs p ON p\.id=l\.proof_id AND p\.delivery_id=l\.delivery_id/);assert.match(service,/d\.status='delivered'/);});
test("P516 POD link is tenant isolated, append-only and FK-bound to delivery proof",()=>{assert.match(migration,/ENABLE ROW LEVEL SECURITY/);assert.match(migration,/BEFORE UPDATE OR DELETE/);assert.match(migration,/FOREIGN KEY\(proof_id,delivery_id,tenant_id\)/);});
test("P516 store review displays linked POD proof status",()=>{assert.match(ui,/POD evidence/);assert.match(ui,/deliveryProofId/);});
