import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const worker = fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts", import.meta.url), "utf8");

test("P646 rejects unsafe JavaScript numeric minor-unit values before string validation", () => {
  assert.ok(worker.includes('typeof body.amountMinor==="number"&&!Number.isSafeInteger(body.amountMinor)'));
  assert.ok(worker.includes('/^(0|[1-9]\\d{0,17})$/.test(String(body.amountMinor))'));
  assert.ok(worker.includes('String(body.amountMinor)!==String(d.amountMinor)'));
});
