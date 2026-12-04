import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const ui=fs.readFileSync(new URL("../../../apps/superadmin/src/CommerceDisputesPanel.tsx",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/chargeback-routes.ts",import.meta.url),"utf8");
test("P503 exposes P502 chargeback ledger integrity diagnostics in the Superadmin queue",()=>{assert.match(ui,/Check ledger integrity/);assert.match(ui,/postingIntegrity/);assert.match(ui,/finance\/chargebacks\/integrity/);assert.match(routes,/finance\/chargebacks\/integrity/);});
