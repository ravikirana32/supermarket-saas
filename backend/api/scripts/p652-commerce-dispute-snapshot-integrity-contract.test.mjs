import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P652 retains dispute identity, status, amount, currency and timestamp guards before synchronization",()=>{
 const validation=worker.slice(worker.indexOf("const body=JSON.parse(raw)"),worker.indexOf("return body;"));
 assert.ok(validation.includes("body.providerDisputeId!==String(d.provider_dispute_id)"));
 assert.ok(validation.includes("body.providerPaymentReference!==String(d.provider_payment_reference)"));
 assert.ok(validation.includes("body.amountMinor)!==String(d.amountMinor)"));
 assert.ok(validation.includes("String(body.currencyCode).toUpperCase()!==String(d.currencyCode).trim().toUpperCase()"));
 assert.ok(validation.includes('["needs_response","under_review","won","lost","closed"].includes(body.status)'));
 assert.ok(validation.includes("Date.parse(body.occurredAt)>Date.now()+MAX_PROVIDER_EVENT_FUTURE_SKEW_MS"));
});
