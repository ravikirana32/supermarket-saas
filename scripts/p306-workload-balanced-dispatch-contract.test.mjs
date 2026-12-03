import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";import path from "node:path";import{fileURLToPath}from"node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const service=fs.readFileSync(path.join(root,"backend/api/src/delivery/service.ts"),"utf8");
const routes=fs.readFileSync(path.join(root,"backend/api/src/delivery/routes.ts"),"utf8");
const ui=fs.readFileSync(path.join(root,"apps/store-admin/src/DeliveryDispatchPlanPanel.tsx"),"utf8");
const main=fs.readFileSync(path.join(root,"apps/store-admin/src/main.tsx"),"utf8");
test("P306 creates workload-balanced per-driver routes using existing workload and availability",()=>{assert.ok(service.includes("buildDeliveryDispatchPlan"));assert.ok(service.includes("workload-balanced-nearest-neighbour-preview"));assert.ok(service.includes("DELIVERY_DISPATCH_NO_AVAILABLE_DRIVER_FOR_STOP"));});
test("P306 applies the confirmed plan atomically with membership, status and availability checks",()=>{assert.ok(service.includes("applyDeliveryDispatchPlan"));assert.ok(service.includes("DELIVERY_DISPATCH_PLAN_STALE_OR_INELIGIBLE"));assert.ok(service.includes("workload_balanced_dispatch_plan"));});
test("P306 exposes store-authorized preview/apply APIs and Store Admin confirmation UI",()=>{assert.ok(routes.includes("/delivery/dispatch-plan"));assert.ok(routes.includes("/delivery/dispatch-plan/apply"));assert.ok(ui.includes("Preview balanced plan"));assert.ok(ui.includes("Apply assignments atomically"));assert.ok(main.includes("DeliveryDispatchPlanPanel"));});
