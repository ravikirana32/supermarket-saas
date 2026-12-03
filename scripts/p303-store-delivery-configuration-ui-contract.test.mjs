import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const ui=fs.readFileSync(path.join(root,"apps/store-admin/src/DeliverySetupPanel.tsx"),"utf8");
const main=fs.readFileSync(path.join(root,"apps/store-admin/src/main.tsx"),"utf8");
const routes=fs.readFileSync(path.join(root,"backend/api/src/delivery/routes.ts"),"utf8");
test("P303 Store Admin provides delivery profile, zone and slot configuration workflows",()=>{
 for(const action of ["delivery/config","delivery/zones","delivery/slots/generate","delivery/slots?from=","/enabled","/close"])
  assert.ok(ui.includes(action)||ui.includes(action.replace("/","")));
 assert.ok(ui.includes("Save delivery profile"));
 assert.ok(ui.includes("Create service zone"));
 assert.ok(ui.includes("Generate slots"));
 assert.ok(main.includes("DeliverySetupPanel"));
});
test("P303 uses existing authenticated tenant/store permission-protected delivery APIs",()=>{
 assert.ok(routes.includes('requireStorePermission("delivery.manage")'));
 assert.ok(routes.includes('"/stores/:storeId/delivery/config"'));
 assert.ok(routes.includes('"/stores/:storeId/delivery/zones"'));
 assert.ok(routes.includes('"/stores/:storeId/delivery/slots/generate"'));
});
