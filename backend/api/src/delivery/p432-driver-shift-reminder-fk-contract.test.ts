import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const migration=fs.readFileSync(new URL("../../../../database/migrations/202612040033-driver-shift-reminder-jobs.sql",import.meta.url),"utf8");
test("P432 adds the composite availability-window key before the tenant-scoped reminder FK",()=>{assert.ok(migration.indexOf("UNIQUE(id,tenant_id)")<migration.indexOf("CREATE TABLE delivery.driver_shift_reminder_jobs"));assert.match(migration,/FOREIGN KEY\(availability_window_id,tenant_id\)/);});
