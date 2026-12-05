import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const client=fs.readFileSync(new URL("../src/billing/refund-dispute-evidence-provider-client.ts",import.meta.url),"utf8");
const contract=fs.readFileSync(new URL("../src/billing/refund-dispute-evidence-submission-contract.ts",import.meta.url),"utf8");
test("P683 evidence provider boundary preserves safe identifiers and diagnostics",()=>{
 assert.ok(client.includes("function safeProviderReason(value:unknown):string|null"));
 assert.ok(client.includes("value.replace(/[\\u0000-\\u001f\\u007f-\\u009f\\u2028\\u2029]/g"));
 assert.equal((client.match(/safeProviderReason\(body\.reason\)/g)||[]).length,2);
 assert.ok(contract.includes("!/[\\u0000-\\u001f\\u007f-\\u009f\\u2028\\u2029]/.test(value)"));
});
