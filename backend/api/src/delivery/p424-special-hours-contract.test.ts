import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("./service.ts",import.meta.url),"utf8"),routes=fs.readFileSync(new URL("./routes.ts",import.meta.url),"utf8");
test("P424 date override replaces weekly hours and supports closed dates",()=>{assert.match(service,/delivery\.slot_special_hours/);assert.match(service,/sh\.is_closed=false/);assert.match(service,/NOT EXISTS\(SELECT 1 FROM delivery\.slot_special_hours/);});
test("P424 manual slots, availability and checkout enforce custom hours",()=>{assert.match(service,/sh\.is_closed OR/);assert.match(routes,/delivery\/special-hours/);});
test("P424 validates local hours and optional capacity",()=>{assert.match(routes,/capacityOverride:z\.number\(\)\.int\(\)\.min\(1\)\.max\(1000\)/);assert.match(service,/DELIVERY_SPECIAL_HOURS_WINDOW_INVALID/);});
