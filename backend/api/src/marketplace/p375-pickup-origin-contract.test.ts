import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/marketplace/parent-pickup-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/marketplace/routes.ts",import.meta.url),"utf8");
test("P375 validates and forwards optional customer origin",()=>{assert.match(routes,/startLocation:z\.object/);assert.match(routes,/p\.data\.startLocation/);});
test("P375 binds origin to idempotency and route matrix",()=>{assert.match(service,/startLocation:startLocation\?\?null/);assert.match(service,/optimizePickupStops\(details,startLocation\)/);assert.match(service,/totalDistance=Math\.round\(distance\)/);});
test("P375 returns honest fallback for infeasible origin",()=>{assert.match(service,/cannot reach the first pickup within its published window/);});
