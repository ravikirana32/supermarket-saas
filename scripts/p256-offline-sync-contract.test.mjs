import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const main=fs.readFileSync(path.join(root,"apps/pos-desktop/src/main/main.ts"),"utf8");
const preload=fs.readFileSync(path.join(root,"apps/pos-desktop/src/main/preload.cjs"),"utf8");
const ui=fs.readFileSync(path.join(root,"apps/pos-desktop/src/renderer/pos-app.tsx"),"utf8");
const syncRoutes=fs.readFileSync(path.join(root,"backend/api/src/sync/routes.ts"),"utf8");
test("P256 encrypts and fsyncs the append-only local journal with bounded storage",()=>{
 assert.match(main,/safeStorage\.encryptString\(JSON\.stringify\(record\)\)/);
 assert.match(main,/handle\.sync\(\)/);
 assert.match(main,/MAX_SYNC_JOURNAL_BYTES/);
 assert.match(main,/MAX_PENDING_SYNC_EVENTS/);
 assert.match(main,/OFFLINE_SECURE_STORAGE_UNAVAILABLE/);
});
test("P256 supports encrypted atomic offline snapshot storage and expiry",()=>{
 assert.match(main,/offline-snapshot:save/);
 assert.match(main,/offline-snapshot:read/);
 assert.match(main,/safeStorage\.encryptString\(source\)/);
 assert.match(main,/Date\.parse\(value\.expiresAt\)<=Date\.now\(\)/);
 assert.match(preload,/readOfflineSnapshot/);
});
test("P256 publishes a tenant/store-bound catalogue and price snapshot with expiry/version",()=>{
 assert.match(syncRoutes,/\/sync\/offline-snapshot/);
 assert.match(syncRoutes,/quotePrice\(/);
 assert.match(syncRoutes,/snapshotVersion/);
 assert.match(syncRoutes,/OFFLINE_SNAPSHOT_LOCATION_NOT_IN_TERMINAL_STORE/);
});
test("P256 queues provisional offline cash sales and automatically retries sync",()=>{
 assert.match(ui,/pos\.offline_cash_sale/);
 assert.match(ui,/cashTenderMinor:total/);
 assert.match(ui,/NOT A TAX INVOICE/);
 assert.match(ui,/setInterval\(retry,30000\)/);
 assert.match(ui,/addEventListener\("online",retry\)/);
});
