import test from "node:test";
import assert from "node:assert/strict";
import { buildApiRouteInventory } from "./p223-api-route-inventory.mjs";
test("P223 every imported Express router is mounted", () => { const r=buildApiRouteInventory(); assert.ok(r.importedRouterCount >= 30, JSON.stringify(r)); assert.deepEqual(r.unmounted, []); assert.deepEqual(r.mountedWithoutImport, []); });
