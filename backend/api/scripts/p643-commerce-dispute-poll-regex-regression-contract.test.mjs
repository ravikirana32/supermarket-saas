import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const worker = fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts", import.meta.url), "utf8");

test("P643 uses actual CR/LF characters for provider event IDs", () => {
  assert.ok(worker.includes(String.raw\`/[\r\n]/.test(body.eventId)\`));
  assert.ok(!worker.includes(String.raw\`/[\\r\\n]/.test(body.eventId)\`));
});

test("P643 bounds minor-unit amounts to non-negative integers of at most 18 digits", () => {
  assert.ok(worker.includes(String.raw\`/^(0|[1-9]\d{0,17})$/.test(String(body.amountMinor))\`));
  assert.ok(!worker.includes(String.raw\`/^(0|[1-9]\\d{0,17})$/.test(String(body.amountMinor))\`));
});

test("P643 requires explicit timezone offsets for both provider timestamps", () => {
  assert.ok(worker.includes(String.raw\`/(?:Z|[+-]\d{2}:\d{2})$/i.test(body.occurredAt)\`));
  assert.ok(worker.includes(String.raw\`/(?:Z|[+-]\d{2}:\d{2})$/i.test(body.evidenceDueAt)\`));
  assert.ok(!worker.includes(String.raw\`/(?:Z|[+-]\\d{2}:\\d{2})$/i.test(body.occurredAt)\`));
});
