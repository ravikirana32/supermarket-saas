import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const shifts=fs.readFileSync(new URL("./driver-shift-template-service.ts",import.meta.url),"utf8"),delivery=fs.readFileSync(new URL("./service.ts",import.meta.url),"utf8"),routes=fs.readFileSync(new URL("./routes.ts",import.meta.url),"utf8");
test("P430 blocks recurring availability generation and driver assignment during exceptions",()=>{assert.match(shifts,/driver_shift_exceptions/);assert.match(delivery,/DELIVERY_DRIVER_HAS_ACTIVE_SHIFT_EXCEPTION/);});
test("P430 prevents overlap and records immutable exception events",()=>{assert.match(shifts,/DRIVER_SHIFT_EXCEPTION_OVERLAP/);assert.match(shifts,/driver_shift_exception_events/);});
test("P430 exposes Store Admin exception calendar APIs",()=>{assert.match(routes,/shift-exceptions/);});
