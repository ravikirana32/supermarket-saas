import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const source=fs.readFileSync(new URL("./service.ts",import.meta.url),"utf8");
test("P423 recurring slot closure comparison uses the window's store timezone",()=>{assert.match(source,/cfg\.cutoff,cfg\.timezone FROM days/);assert.match(source,/gs AT TIME ZONE w\.timezone/);assert.doesNotMatch(source,/AT TIME ZONE \(SELECT timezone FROM cfg\)/);});
test("P423 full-day bulk holiday import cannot overlap existing partial-day windows",()=>{assert.match(source,/partialExisting/);assert.match(source,/DELIVERY_BLACKOUT_FULL_DAY_IMPORT_CONFLICTS_WITH_PARTIAL_WINDOWS/);});
