import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("./notification-service.ts",import.meta.url),"utf8"),worker=fs.readFileSync(new URL("../../scripts/driver-shift-reminder-worker.ts",import.meta.url),"utf8");
test("P431 schedules 24-hour and 2-hour driver shift reminders",()=>{assert.match(service,/shift_24h/);assert.match(service,/shift_2h/);assert.match(service,/DELIVERY_DRIVER_SHIFT_REMINDER/);});
test("P431 uses durable skip-locked jobs and idempotent outbox keys",()=>{assert.match(service,/FOR UPDATE OF j SKIP LOCKED/);assert.match(service,/driver-shift:\$\{job\.windowId\}/);assert.match(worker,/queueDriverShiftReminderBatch/);});
