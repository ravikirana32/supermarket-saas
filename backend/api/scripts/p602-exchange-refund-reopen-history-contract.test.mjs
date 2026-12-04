import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/commerce/exchange-settlement-payment-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
test("P602 exchange refund reopen history is tenant scoped and bounded to ten records",()=>{assert.match(service,/listExchangeSettlementRefundReopenHistory/);assert.match(service,/q\.tenant_id=:tenantId AND q\.quote_id=:quoteId/);assert.match(service,/ORDER BY q\.created_at DESC,q\.id DESC LIMIT 10/);});
test("P602 history exposes immutable request and decision evidence",()=>{assert.match(service,/q\.requested_by AS "requestedBy"/);assert.match(service,/d\.reviewed_by AS "reviewedBy"/);assert.match(service,/d\.decision/);assert.match(service,/d\.note AS "decisionNote"/);});
test("P602 finance history endpoint and Store Admin timeline are available",()=>{assert.match(routes,/commerce-exchange-quotes\/:quoteId\/reopen-refund-history/);assert.match(ui,/View reopen review history/);assert.match(ui,/Exchange refund reopen review history/);});
