import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const worker = fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts", import.meta.url), "utf8");

test("P644 requires provider currency codes to be canonical uppercase three-letter values", () => {
  assert.ok(worker.includes("!/^[A-Z]{3}$/.test(String(body.currencyCode))"));
  assert.ok(!worker.includes("!/^[A-Z]{3}$/.test(String(body.currencyCode).toUpperCase())"));
  assert.ok(worker.includes("String(body.currencyCode).toUpperCase()!==String(d.currencyCode).trim().toUpperCase()"));
});
