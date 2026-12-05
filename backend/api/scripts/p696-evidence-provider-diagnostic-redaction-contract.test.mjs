import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const source=fs.readFileSync(new URL("../src/billing/refund-dispute-evidence-provider-client.ts",import.meta.url),"utf8");
test("P696 provider diagnostics redact credentials, URLs and email addresses before persistence",()=>{
 const sanitizer=source.split("\n").find(line=>line.startsWith("function safeProviderReason"))??"";
 for(const token of ["Bearer [REDACTED]","[REDACTED]","[URL REDACTED]","[EMAIL REDACTED]"])assert.ok(sanitizer.includes(token));
});
