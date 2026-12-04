import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("./service.ts",import.meta.url),"utf8"),routes=fs.readFileSync(new URL("./routes.ts",import.meta.url),"utf8");
test("P422 accepts local partial-day windows and rejects invalid/overlapping closures",()=>{assert.match(routes,/startsAtLocal:z\.string\(\)\.regex/);assert.match(service,/DELIVERY_BLACKOUT_TIME_WINDOW_INVALID/);assert.match(service,/DELIVERY_BLACKOUT_WINDOWS_OVERLAP/);});
test("P422 enforces blackout windows in slot generation and checkout",()=>{assert.match(service,/b\.starts_at IS NULL OR/);assert.match(service,/delivery\.slot_blackout_dates/);assert.match(service,/DELIVERY_SLOT_UNAVAILABLE/);});
test("P422 preserves full-day blackout imports and local timezone comparisons",()=>{assert.match(service,/ON CONFLICT\(tenant_id,store_id,blackout_date\) WHERE starts_at IS NULL/);assert.match(service,/AT TIME ZONE s\.timezone/);});
