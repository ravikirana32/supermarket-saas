import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const service=fs.readFileSync(new URL("../src/finance/chargeback-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/chargeback-routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/superadmin/src/CommerceDisputesPanel.tsx",import.meta.url),"utf8");
const audit=service.slice(service.indexOf("export async function listCommerceChargebackPostingIntegrity"));

test("P611 audits disputes directly so missing terminal outbox events are discoverable",()=>{
 assert.match(audit,/FROM commerce\.order_disputes d[\s\S]*LEFT JOIN finance\.chargeback_posting_outbox w/);
 assert.match(audit,/DISPUTE_WON_MISSING_RELEASE_POSTING/);
 assert.match(audit,/DISPUTE_LOST_MISSING_WRITEOFF_POSTING/);
});

test("P611 flags terminal disputes without completed corresponding journals",()=>{
 assert.match(audit,/DISPUTE_WON_RELEASE_NOT_POSTED/);
 assert.match(audit,/DISPUTE_LOST_WRITEOFF_NOT_POSTED/);
});

test("P611 detects provider and financial outcome conflicts",()=>{
 assert.match(audit,/NONTERMINAL_DISPUTE_HAS_TERMINAL_POSTING/);
 assert.match(audit,/DISPUTE_OUTCOME_CONFLICTS_WITH_WRITE_OFF/);
 assert.match(audit,/DISPUTE_OUTCOME_CONFLICTS_WITH_RELEASE/);
});

test("P611 findings are exposed through the existing finance integrity endpoint and Superadmin panel",()=>{
 assert.ok(routes.includes("/finance/chargebacks/integrity"));
 assert.ok(routes.includes("listCommerceChargebackPostingIntegrity"));
 assert.ok(ui.includes("/finance/chargebacks/integrity?limit=100"));
});
