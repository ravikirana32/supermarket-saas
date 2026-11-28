import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildFrontendArtifactReport } from "./p224-frontend-artifact-smoke.mjs";
test("P224 validates web HTML/local assets and mobile export",()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),"p224-builds-"));
 for(const dir of ["apps/storefront/dist","apps/superadmin/dist","apps/pos-desktop/dist/renderer"]){
  fs.mkdirSync(path.join(root,dir,"assets"),{recursive:true});
  fs.writeFileSync(path.join(root,dir,"index.html"),'<html><script src="./assets/app.js"></script></html>');
  fs.writeFileSync(path.join(root,dir,"assets/app.js"),"console.log('ok')");
 }
 const mobile=path.join(root,"apps/customer-mobile/dist-android");fs.mkdirSync(path.join(mobile,"bundles"),{recursive:true});
 fs.writeFileSync(path.join(mobile,"metadata.json"),'{"version":1}');fs.writeFileSync(path.join(mobile,"bundles/android-app.js"),"// bundle");
 const report=buildFrontendArtifactReport(root);assert.equal(report.failed,0,JSON.stringify(report));assert.equal(report.passed,4);
});
