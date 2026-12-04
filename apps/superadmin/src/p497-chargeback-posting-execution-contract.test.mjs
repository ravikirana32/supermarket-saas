import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const ui=fs.readFileSync(new URL("../../../apps/superadmin/src/CommerceDisputesPanel.tsx",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/chargeback-routes.ts",import.meta.url),"utf8");
test("P497 Superadmin can invoke the bounded MFA-protected chargeback posting worker",()=>{assert.match(ui,/Process due postings/);assert.match(ui,/finance\/chargebacks\/reconcile/);assert.match(ui,/postingResult/);assert.match(routes,/finance\/chargebacks\/reconcile/);assert.match(routes,/requireRecentMfa/);assert.match(routes,/max\(500\)/);});
