import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
const sha=b=>crypto.createHash("sha256").update(b).digest("hex");
export const hashFile=p=>sha(fs.readFileSync(p));
const manifestPaths=["package.json","backend/api/package.json","apps/superadmin/package.json","apps/storefront/package.json","apps/pos-desktop/package.json","apps/customer-mobile/package.json"];
export function manifestHash(root="."){return sha(manifestPaths.map(p=>`${p}  ${hashFile(path.join(root,p))}`).join("\n")+"\n")}
const iso=s=>typeof s==="string"&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(s)&&Number.isFinite(Date.parse(s));
const digest=s=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
export function validateGenerationReceipt({receipt,lockfilePath,expected,now="2026-11-27T00:00:00Z"}){
 const errors=[];
 if(!receipt||typeof receipt!=="object")return {status:"BLOCKED",errors:["GENERATION_RECEIPT_MISSING"]};
 for(const k of ["receiptId","generatedBy","changeReference","packageManager","registryOrigin","generatedAt","dependencyInventorySha256","dependencyInventoryFileSha256","packageManifestsSha256","dependencyDecisionLedgerSha256","lockfileSha256","lockfilePath","authorizationSha256"])if(typeof receipt[k]!=="string"||!receipt[k].trim())errors.push(`GENERATION_FIELD_REQUIRED:${k}`);
 if(receipt.schemaVersion!==1||receipt.phase!=="P198")errors.push("GENERATION_RECEIPT_SCHEMA_INVALID");
 if(receipt.status!=="GENERATED")errors.push("GENERATION_STATUS_NOT_SUCCESS");
 if(receipt.packageManager!=="pnpm@10.0.0")errors.push("PACKAGE_MANAGER_NOT_PINNED");
 if(!iso(receipt.generatedAt)||Date.parse(receipt.generatedAt)>Date.parse(now))errors.push("GENERATION_TIMESTAMP_INVALID");
 try{const u=new URL(receipt.registryOrigin);if(u.protocol!=="https:"||u.username||u.password||u.pathname!=="/"&&u.pathname!==""||u.search||u.hash)errors.push("REGISTRY_ORIGIN_INVALID")}catch{errors.push("REGISTRY_ORIGIN_INVALID")}
 for(const k of ["dependencyInventorySha256","dependencyInventoryFileSha256","packageManifestsSha256","dependencyDecisionLedgerSha256","lockfileSha256","authorizationSha256"])if(!digest(receipt[k]))errors.push(`DIGEST_INVALID:${k}`);
 if(receipt.lockfilePath!=="pnpm-lock.yaml")errors.push("LOCKFILE_PATH_INVALID");
 if(expected)for(const [k,v] of Object.entries(expected))if(receipt[k]!==v)errors.push(`GENERATION_BINDING_MISMATCH:${k}`);
 if(!lockfilePath||!fs.existsSync(lockfilePath))errors.push("REAL_LOCKFILE_MISSING");
 else if(digest(receipt.lockfileSha256)&&hashFile(lockfilePath)!==receipt.lockfileSha256)errors.push("LOCKFILE_SHA256_MISMATCH");
 return {status:errors.length?"BLOCKED":"GENERATION_RECEIPT_VALID",errors};
}
export function validateInstallReceipt({receipt,expected,lockfilePath,now="2026-11-27T00:00:00Z"}){
 const errors=[];
 if(!receipt||typeof receipt!=="object")return {status:"BLOCKED",errors:["INSTALL_RECEIPT_MISSING"]};
 for(const k of ["receiptId","executedBy","changeReference","startedAt","completedAt","packageManager","command","lockfileSha256","packageManifestsSha256","environmentFingerprintSha256","generationReceiptSha256"])if(typeof receipt[k]!=="string"||!receipt[k].trim())errors.push(`INSTALL_FIELD_REQUIRED:${k}`);
 if(receipt.status!=="SUCCESS")errors.push("FROZEN_INSTALL_NOT_SUCCESSFUL");
 if(receipt.packageManager!=="pnpm@10.0.0")errors.push("INSTALL_PACKAGE_MANAGER_NOT_PINNED");
 if(receipt.command!=="pnpm install --frozen-lockfile --ignore-scripts")errors.push("INSTALL_COMMAND_NOT_FROZEN_OR_SCRIPTS_NOT_DISABLED");
 if(receipt.lifecycleScriptsEnabled!==false)errors.push("LIFECYCLE_SCRIPTS_MUST_BE_DISABLED");
 if(!iso(receipt.startedAt)||!iso(receipt.completedAt)||Date.parse(receipt.completedAt)<Date.parse(receipt.startedAt)||Date.parse(receipt.completedAt)>Date.parse(now))errors.push("INSTALL_TIME_WINDOW_INVALID");
 for(const k of ["lockfileSha256","packageManifestsSha256","environmentFingerprintSha256","generationReceiptSha256"])if(!digest(receipt[k]))errors.push(`INSTALL_DIGEST_INVALID:${k}`);
 if(expected)for(const [k,v] of Object.entries(expected))if(receipt[k]!==v)errors.push(`INSTALL_BINDING_MISMATCH:${k}`);
 if(!lockfilePath||!fs.existsSync(lockfilePath))errors.push("INSTALL_LOCKFILE_MISSING");
 else if(digest(receipt.lockfileSha256)&&hashFile(lockfilePath)!==receipt.lockfileSha256)errors.push("INSTALL_LOCKFILE_SHA256_MISMATCH");
 return {status:errors.length?"BLOCKED":"FROZEN_INSTALL_RECEIPT_VALID",errors};
}
export function validateBuildReceipt({receipt,expected,now="2026-11-27T00:00:00Z"}){
 const errors=[];
 if(!receipt||typeof receipt!=="object")return {status:"BLOCKED",errors:["BUILD_RECEIPT_MISSING"]};
 for(const k of ["receiptId","executedBy","changeReference","startedAt","completedAt","workspace","command","environmentFingerprintSha256","installReceiptSha256","packageManifestsSha256"])if(typeof receipt[k]!=="string"||!receipt[k].trim())errors.push(`BUILD_FIELD_REQUIRED:${k}`);
 if(receipt.status!=="SUCCESS")errors.push("BUILD_NOT_SUCCESSFUL");
 if(receipt.command!=="pnpm -r build")errors.push("BUILD_COMMAND_INVALID");
 if(!iso(receipt.startedAt)||!iso(receipt.completedAt)||Date.parse(receipt.completedAt)<Date.parse(receipt.startedAt)||Date.parse(receipt.completedAt)>Date.parse(now))errors.push("BUILD_TIME_WINDOW_INVALID");
 for(const k of ["environmentFingerprintSha256","installReceiptSha256","packageManifestsSha256"])if(!digest(receipt[k]))errors.push(`BUILD_DIGEST_INVALID:${k}`);
 if(expected)for(const [k,v] of Object.entries(expected))if(receipt[k]!==v)errors.push(`BUILD_BINDING_MISMATCH:${k}`);
 return {status:errors.length?"BLOCKED":"BUILD_RECEIPT_VALID",errors};
}
export function auditEvidenceChain({root=".",now="2026-11-27T00:00:00Z"}={}){
 const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),"utf8")),exists=p=>fs.existsSync(path.join(root,p));
 const blockers=[],checks={};
 const inv="artifacts/p182-dependency-review-inventory.json",ledger="artifacts/p196-dependency-decision-ledger.json",p182="artifacts/p182-dependency-review-approval.json",p180="artifacts/p180-lockfile-approval-evidence.json",p190="artifacts/p190-lockfile-generation-authorization.json";
 const gen="artifacts/p198-lockfile-generation-receipt.json",install="artifacts/p198-frozen-install-receipt.json",build="artifacts/p198-build-evidence-receipt.json",lock="pnpm-lock.yaml";
 const required=[inv,ledger];
 if(required.some(p=>!exists(p)))return {phase:"P198",status:"BLOCKED",blockers:["P182_OR_P196_EVIDENCE_MISSING"],checks,execution:{registryAccess:false,lockfileWrite:false,installation:false,build:false}};
 const inventory=read(inv),decisionLedger=read(ledger),inventoryFileSha256=hashFile(path.join(root,inv)),packageManifestsSha256=manifestHash(root);
 checks.manifestBinding=decisionLedger.packageManifestsSha256===packageManifestsSha256;
 checks.inventoryBinding=decisionLedger.inventoryFileSha256===inventoryFileSha256&&decisionLedger.inventorySemanticSha256===inventory.inventorySha256;
 if(!checks.manifestBinding)blockers.push("P196_MANIFEST_BINDING_STALE");
 if(!checks.inventoryBinding)blockers.push("P196_INVENTORY_BINDING_STALE");
 checks.ownerDependencyDecisions=Array.isArray(decisionLedger.decisions)&&decisionLedger.decisions.length===inventory.sharedDependencySpecDrifts.length&&decisionLedger.decisions.every(d=>d.decisionStatus==="APPROVED"&&d.approvedSpecifier&&d.approvedVersion&&d.owner&&d.changeReference&&d.decidedAt);
 if(!checks.ownerDependencyDecisions)blockers.push("P196_OWNER_DECISIONS_PENDING");
 checks.p182Approval=exists(p182);if(!checks.p182Approval)blockers.push("P182_APPROVAL_MISSING");
 checks.p180Approval=exists(p180);if(!checks.p180Approval)blockers.push("P180_APPROVAL_MISSING");
 checks.p190Authorization=exists(p190);if(!checks.p190Authorization)blockers.push("P190_GENERATION_AUTHORIZATION_MISSING");
 let generation=null;
 if(exists(gen)){
  generation=read(gen);
  const r=validateGenerationReceipt({receipt:generation,lockfilePath:path.join(root,lock),expected:{
   dependencyInventorySha256:inventory.inventorySha256,dependencyInventoryFileSha256:inventoryFileSha256,
   packageManifestsSha256,dependencyDecisionLedgerSha256:hashFile(path.join(root,ledger))
  },now});
  checks.generationReceipt=r;if(r.status!=="GENERATION_RECEIPT_VALID")blockers.push(...r.errors);
 }else{checks.generationReceipt={status:"MISSING"};blockers.push("GENERATION_RECEIPT_MISSING")}
 let installation=null;
 if(exists(install)){
  installation=read(install);
  const r=validateInstallReceipt({receipt:installation,lockfilePath:path.join(root,lock),expected:{
   lockfileSha256:generation?.lockfileSha256,packageManifestsSha256,
   generationReceiptSha256:hashFile(path.join(root,gen))
  },now});
  checks.frozenInstallReceipt=r;if(r.status!=="FROZEN_INSTALL_RECEIPT_VALID")blockers.push(...r.errors);
 }else{checks.frozenInstallReceipt={status:"MISSING"};blockers.push("FROZEN_INSTALL_RECEIPT_MISSING")}
 if(exists(build)){
  const b=read(build),r=validateBuildReceipt({receipt:b,expected:{
   installReceiptSha256:exists(install)?hashFile(path.join(root,install)):undefined,
   packageManifestsSha256
  },now});
  checks.buildReceipt=r;if(r.status!=="BUILD_RECEIPT_VALID")blockers.push(...r.errors);
 }else{checks.buildReceipt={status:"MISSING"};blockers.push("BUILD_RECEIPT_MISSING")}
 checks.lockfilePresent=exists(lock);if(!checks.lockfilePresent)blockers.push("REAL_PNPM_LOCKFILE_MISSING");
 return {phase:"P198",status:blockers.length?"BLOCKED":"EVIDENCE_CHAIN_VALID_PENDING_RELEASE_APPROVAL",evaluatedAt:now,
  bindings:{inventoryFileSha256,packageManifestsSha256,dependencyDecisionLedgerSha256:hashFile(path.join(root,ledger))},
  checks,blockers:[...new Set(blockers)],
  execution:{registryAccess:false,lockfileWrite:false,installation:false,build:false},
  note:"This audit validates receipts only. It does not generate a lockfile, install packages, build workspaces or authorize execution."};
}
