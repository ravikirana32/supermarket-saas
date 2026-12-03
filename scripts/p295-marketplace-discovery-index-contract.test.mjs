import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const migration=fs.readFileSync(path.join(root,"database/migrations/202612030010-marketplace-discovery-search-index.sql"),"utf8");
const service=fs.readFileSync(path.join(root,"backend/api/src/storefront/discovery-index-service.ts"),"utf8");
const routes=fs.readFileSync(path.join(root,"backend/api/src/storefront/discovery-routes.ts"),"utf8");
test("P295 shared projection is indexed and refreshed from all discovery source tables",()=>{
 for(const token of ["marketplace_store_search_index","USING GIN(search_document)","marketplace_search_storefront_sync","marketplace_search_store_sync","marketplace_search_address_sync","marketplace_search_profile_sync","marketplace_search_hours_sync"])
  assert.ok(migration.includes(token),token);
});
test("P295 public search uses one shared indexed query, not sequential tenant transactions",()=>{
 assert.ok(service.includes("FROM commerce.marketplace_store_search_index i"));
 assert.ok(service.includes("websearch_to_tsquery"));
 assert.ok(!service.includes("activeTenantIds"));
 assert.ok(!service.includes("for(const tenant"));
});
test("P295 captures daily impressions and clicks and exposes store-scoped analytics",()=>{
 assert.ok(migration.includes("marketplace_discovery_daily_metrics"));
 assert.ok(service.includes("record_marketplace_discovery_metrics"));
 assert.ok(service.includes("clickThroughRate"));
 assert.ok(routes.includes("/stores/:storeId/discovery/analytics"));
});
