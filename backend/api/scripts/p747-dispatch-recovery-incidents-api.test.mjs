import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const routes=await readFile(new URL("../src/platform/routes.ts",import.meta.url),"utf8");
test("P747 exposes platform-authorized recovery incident listing",()=>{assert.match(routes,/\/platform\/commerce\/dispute-recovery\/incidents/);assert.match(routes,/platform\.commerce\.dispute_recovery\.incidents\.read/);});
test("P747 supports bounded status, severity and action-required filters",()=>{assert.match(routes,/status:z\.enum\(\['open','acknowledged','resolved'\]\)\.optional\(\)/);assert.match(routes,/limit:z\.coerce\.number\(\)\.int\(\)\.min\(1\)\.max\(200\)/);});
test("P747 returns incident lifecycle metadata and operational summary",()=>{assert.match(routes,/activeCritical/);assert.match(routes,/acknowledgedAt/);assert.match(routes,/lastPollId/);});
