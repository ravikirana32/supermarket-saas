#!/usr/bin/env node
import fs from "node:fs";import path from "node:path";import crypto from "node:crypto";
import {fileURLToPath} from "node:url";
import {parsePnpmLock,compareImporterDeclarations,auditProvenance,buildResolutionInventory,sha256} from "./p192-lockfile-provenance-lib.mjs";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const readJson=p=>JSON.parse(fs.readFileSync(path.join(root,p),"utf8"));
const hash=p=>sha256(fs.readFileSync(path.join(root,p)));
const manifestPaths=["package.json","backend/api/package.json","apps/superadmin/package.json","apps/storefront/package.json","apps/pos-desktop/package.json","apps/customer-mobile/package.json"];
const manifests=manifestPaths.map(p=>({path:p,data:readJson(p)}));
const manifestDigest=sha256(manifestPaths.map(p=>`${p}  ${hash(p)}`).join("\n")+"\n");
const inventoryPath="artifacts/p182-dependency-review-inventory.json";
const inventoryHash=hash(inventoryPath);
const lockPath=path.join(root,"pnpm-lock.yaml");
const lockText=fs.existsSync(lockPath)?fs.readFileSync(lockPath,"utf8"):null;
const optional=p=>fs.existsSync(path.join(root,p))?readJson(p):null;
const receipt=optional("artifacts/p190-lockfile-generation-record.json");
const authRaw=optional("artifacts/p190-lockfile-generation-authorization.json");
const authorization=authRaw?{...authRaw,fileSha256:hash("artifacts/p190-lockfile-generation-authorization.json")}:null;
const approval=optional("artifacts/p180-lockfile-approval-evidence.json");
const provenance=auditProvenance({lockfileText:lockText,receipt,authorization,approval,manifestDigest,inventoryFileSha256:inventoryHash});
let parsed=null,comparison={missingImporters:[],differences:[]},resolutions=[],resolutionSummary={packageCount:0,missingIntegrityCount:0,peerDependencyPackageCount:0};
if(lockText){
 parsed=parsePnpmLock(lockText);
 comparison=compareImporterDeclarations(manifests,parsed);
 resolutions=buildResolutionInventory(parsed);
 resolutionSummary={packageCount:resolutions.length,missingIntegrityCount:resolutions.filter(x=>!x.hasIntegrity).length,peerDependencyPackageCount:resolutions.filter(x=>x.peerDependencies).length};
}
const errors=[...provenance.errors,...(parsed?.errors||[]),...(comparison.missingImporters.map(x=>`IMPORTER_MISSING:${x}`)),...comparison.differences.map(x=>`${x.type}:${x.importer}:${x.name}`)];
const signoff={
 required:["reviewer","reviewedAt","changeReference","lockfileSha256","authorizationSha256","dependencyInventorySha256","manifestDigest","securityReviewed","lifecycleScriptsReviewed","licensesReviewed","peerDependenciesReviewed","resolutionDiffReviewed","rollbackTested"],
 complete:!!approval&&["reviewer","reviewedAt","changeReference","lockfileSha256","authorizationSha256","dependencyInventorySha256","manifestDigest","securityReviewed","lifecycleScriptsReviewed","licensesReviewed","peerDependenciesReviewed","resolutionDiffReviewed","rollbackTested"].every(k=>approval[k]!==undefined&&approval[k]!==""&&approval[k]!==false),
 approvalPresent:!!approval
};
const report={phase:"P192",generatedAt:new Date().toISOString(),status:errors.length?"BLOCKED":(signoff.complete?"READY_FOR_SEPARATE_INSTALL_GATE":"OWNER_SIGNOFF_REQUIRED"),
 provenance:{...provenance,manifestDigest,dependencyInventoryFileSha256:inventoryHash},
 importerComparison:comparison,
 resolutionSummary,
 resolutionInventory:resolutions,
 ownerSignoff:signoff,
 execution:{registryAccess:false,lockfileGeneration:false,installation:false,builds:false},
 errors,
 nextAction:errors.length?"Supply genuine lockfile and matching P190/P180 evidence, then rerun the audit.":"Complete independent owner review of the exact resolved dependency inventory before any separately approved install."
};
fs.writeFileSync(path.join(root,"artifacts/p192-lockfile-provenance-audit.json"),JSON.stringify(report,null,2)+"\n");
console.log(JSON.stringify(report,null,2));
if(errors.length)process.exit(2);
