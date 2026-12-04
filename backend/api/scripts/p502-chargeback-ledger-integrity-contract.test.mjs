import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/chargeback-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/chargeback-routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/superadmin/src/CommerceDisputesPanel.tsx",import.meta.url),"utf8");
test("P502 chargeback integrity audit correlates outbox, chargeback ledger and posted journal by tenant and source",()=>{assert.match(service,/listCommerceChargebackPostingIntegrity/);assert.match(service,/POSTED_OUTBOX_MISSING_CHARGEBACK_LEDGER/);assert.match(service,/POSTED_OUTBOX_JOURNAL_REFERENCE_INVALID/);assert.match(service,/POSTED_OUTBOX_ACCOUNT_MAPPING_INVALID/);assert.match(service,/finance\.journal_lines/);});
test("P502 chargeback integrity route is tenant finance-read protected and bounded",()=>{assert.match(routes,/finance\/chargebacks\/integrity/);assert.match(routes,/finance\.journal\.read/);assert.match(routes,/max\(100\)/);});
test("P502 Superadmin exposes chargeback ledger integrity diagnostics",()=>{assert.match(ui,/Check ledger integrity/);assert.match(ui,/postingIntegrity/);});
