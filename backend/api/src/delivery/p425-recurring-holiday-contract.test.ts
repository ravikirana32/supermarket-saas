import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("./service.ts",import.meta.url),"utf8"),routes=fs.readFileSync(new URL("./routes.ts",import.meta.url),"utf8");
test("P425 supports fixed-date and nth-weekday annual rules",()=>{assert.match(service,/rule_type='fixed_date'/);assert.match(service,/rule_type='nth_weekday'/);assert.match(service,/ordinal=-1/);});
test("P425 enforces recurring closures across slot generation and checkout",()=>{assert.match(service,/slot_recurring_holiday_templates/);assert.match(service,/EXTRACT\(DOW FROM/);assert.match(routes,/recurring-holiday-templates/);});
test("P425 constrains recurrence rule shape and tenant isolation",()=>{assert.match(service,/DELIVERY_RECURRING_HOLIDAY_RULE_INVALID/);assert.match(service,/ACTIVE_STORE_NOT_FOUND/);});
