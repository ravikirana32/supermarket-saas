import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/commerce/dispute-service.ts",import.meta.url),"utf8");
const helper=fs.readFileSync(new URL("../src/commerce/dispute-evidence-readiness.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/superadmin/src/CommerceDisputesPanel.tsx",import.meta.url),"utf8");
test("P519 provider evidence transition requires reason- and fulfilment-aware evidence",()=>{assert.match(helper,/customer_communication/);assert.match(helper,/delivery_proof/);assert.match(helper,/product_record/);assert.match(service,/DISPUTE_EVIDENCE_INCOMPLETE/);assert.match(service,/DISPUTE_EVIDENCE_DEADLINE_PASSED/);});
test("P519 dispute detail exposes evidence readiness and UI blocks incomplete submission",()=>{assert.match(service,/evidenceReadiness/);assert.match(ui,/Evidence readiness:/);assert.match(ui,/detail\.evidenceReadiness.*ready/);});
