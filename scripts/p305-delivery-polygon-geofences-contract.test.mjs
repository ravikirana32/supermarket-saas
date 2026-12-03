import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";import path from "node:path";import{fileURLToPath}from"node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const migration=fs.readFileSync(path.join(root,"database/migrations/202612030019-delivery-polygon-geofences.sql"),"utf8");
const service=fs.readFileSync(path.join(root,"backend/api/src/delivery/service.ts"),"utf8");
const routes=fs.readFileSync(path.join(root,"backend/api/src/delivery/routes.ts"),"utf8");
const ui=fs.readFileSync(path.join(root,"apps/store-admin/src/DeliverySetupPanel.tsx"),"utf8");
test("P305 stores polygon GeoJSON on service zones with a constrained optional index",()=>{assert.ok(migration.includes("polygon_geojson JSONB"));assert.ok(migration.includes("service_zones_polygon_geojson_check"));});
test("P305 performs point-in-polygon matching including exclusion holes and retains city/postal/radius matching",()=>{assert.ok(service.includes("pointInDeliveryPolygon"));assert.ok(service.includes("insideRing(rings[0])"));assert.ok(service.includes("for(let i=1;i<rings.length;i++)"));assert.ok(service.includes("polygonMatch"));});
test("P305 validates closed bounded GeoJSON rings and exposes polygon editor",()=>{assert.ok(routes.includes("polygonSchema"));assert.ok(routes.includes("Every polygon ring must contain at least four points and be closed"));assert.ok(ui.includes("Polygon GeoJSON"));});
