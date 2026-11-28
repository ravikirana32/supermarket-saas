import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
const sha=s=>crypto.createHash("sha256").update(s).digest("hex");
export const sha256File=file=>sha(fs.readFileSync(file));
export const canonicalJson=value=>JSON.stringify(value,Object.keys(value||{}).sort());
export const hashJson=value=>sha(JSON.stringify(value));
const manifestPaths=["package.json","backend/api/package.json","apps/superadmin/package.json","apps/storefront/package.json","apps/pos-desktop/package.json","apps/customer-mobile/package.json"];
export function currentManifestDigest(root="."){
 return sha(manifestPaths.map(p=>`${p}  ${sha256File(path.join(root,p))}`).join("\n")+"\n");
}
export function buildDecisionLedger({inventory,inventoryFileSha256,manifestDigest}){
 const rows=(inventory.sharedDependencySpecDrifts||[]).map((d,i)=>({
  decisionId:`DEP-${String(i+1).padStart(3,"0")}`,package:d.name,
  observedSpecs:d.distinctSpecs,decisionStatus:"PENDING_OWNER_DECISION",
  approvedSpecifier:null,approvedVersion:null,reason:null,owner:null,changeReference:null,
  decidedAt:null,reviewBy:null,sourceInventorySha256:inventoryFileSha256
 }));
 return {schemaVersion:"1.0",phase:"P196",status:"PENDING_OWNER_DECISIONS",
  packageManager:inventory.packageManager,inventorySemanticSha256:inventory.inventorySha256,
  inventoryFileSha256,packageManifestsSha256:manifestDigest,
  generatedAt:"2026-11-27",decisions:rows,
  instruction:"No dependency specifier or version is approved by this ledger. Owner review and a separate approval record are required."};
}
export function validateDecisionLedger({ledger,inventory,inventoryFileSha256,manifestDigest}){
 const errors=[];
 if(ledger?.schemaVersion!=="1.0")errors.push("LEDGER_SCHEMA_INVALID");
 if(ledger?.phase!=="P196")errors.push("LEDGER_PHASE_INVALID");
 if(ledger?.inventorySemanticSha256!==inventory?.inventorySha256)errors.push("INVENTORY_SEMANTIC_HASH_STALE");
 if(ledger?.inventoryFileSha256!==inventoryFileSha256)errors.push("INVENTORY_FILE_HASH_STALE");
 if(ledger?.packageManifestsSha256!==manifestDigest)errors.push("PACKAGE_MANIFEST_HASH_STALE");
 const expected=(inventory?.sharedDependencySpecDrifts||[]).map(x=>x.name).sort();
 const actual=(ledger?.decisions||[]).map(x=>x.package).sort();
 if(JSON.stringify(expected)!==JSON.stringify(actual))errors.push("DECISION_COVERAGE_MISMATCH");
 for(const row of ledger?.decisions||[]){
  if(row.decisionStatus==="PENDING_OWNER_DECISION"){
   if(row.approvedSpecifier!==null||row.approvedVersion!==null||row.owner!==null||row.decidedAt!==null)errors.push(`PENDING_DECISION_HAS_APPROVAL_FIELDS:${row.decisionId}`);
  }else if(row.decisionStatus==="APPROVED"){
   for(const k of ["approvedSpecifier","approvedVersion","reason","owner","changeReference","decidedAt"])if(typeof row[k]!=="string"||!row[k].trim())errors.push(`APPROVAL_FIELD_REQUIRED:${row.decisionId}:${k}`);
   if(!/^\d{4}-\d\d-\d\dT/.test(row.decidedAt||""))errors.push(`APPROVAL_TIMESTAMP_INVALID:${row.decisionId}`);
  }else errors.push(`DECISION_STATUS_INVALID:${row.decisionId}`);
 }
 return {status:errors.length?"BLOCKED":ledger.status==="APPROVED"?"APPROVAL_FIELDS_COMPLETE_PENDING_CHAIN":"PENDING_OWNER_DECISIONS",errors};
}
export function validateExceptions({exceptions,decisionLedgerSha256,now="2026-11-27T00:00:00.000Z"}){
 const errors=[],seen=new Set();
 if(!Array.isArray(exceptions))return {status:"BLOCKED",errors:["EXCEPTIONS_ARRAY_REQUIRED"]};
 for(const e of exceptions){
  if(!e.exceptionId||seen.has(e.exceptionId))errors.push("EXCEPTION_ID_MISSING_OR_DUPLICATE");
  seen.add(e.exceptionId);
  if(e.decisionLedgerSha256!==decisionLedgerSha256)errors.push(`EXCEPTION_LEDGER_BINDING_MISMATCH:${e.exceptionId}`);
  for(const k of ["package","scope","justification","owner","changeReference","createdAt","expiresAt"])if(typeof e[k]!=="string"||!e[k].trim())errors.push(`EXCEPTION_FIELD_REQUIRED:${e.exceptionId}:${k}`);
  if(!/^\d{4}-\d\d-\d\dT/.test(e.expiresAt||""))errors.push(`EXCEPTION_EXPIRY_INVALID:${e.exceptionId}`);
  else if(Date.parse(e.expiresAt)<=Date.parse(now))errors.push(`EXCEPTION_EXPIRED:${e.exceptionId}`);
  if(!["PENDING","APPROVED","REVOKED"].includes(e.status))errors.push(`EXCEPTION_STATUS_INVALID:${e.exceptionId}`);
  if(e.status==="APPROVED"&&(!e.approvedBy||!e.approvedAt))errors.push(`EXCEPTION_APPROVAL_MISSING:${e.exceptionId}`);
 }
 return {status:errors.length?"BLOCKED":"EXCEPTIONS_VALIDATION_PASS",errors,count:exceptions.length};
}
export function validateApprovalChain({chain,ledgerSha256,inventoryFileSha256,manifestDigest}){
 const errors=[];let previous="GENESIS";
 if(!Array.isArray(chain)||!chain.length)return {status:"BLOCKED",errors:["APPROVAL_CHAIN_EMPTY"],verifiedEntries:0};
 for(let i=0;i<chain.length;i++){
  const e=chain[i],id=e.entryId||`INDEX_${i}`;
  if(e.sequence!==i+1)errors.push(`SEQUENCE_INVALID:${id}`);
  if(e.previousEntrySha256!==previous)errors.push(`PREVIOUS_HASH_MISMATCH:${id}`);
  if(e.decisionLedgerSha256!==ledgerSha256)errors.push(`LEDGER_HASH_MISMATCH:${id}`);
  if(e.inventoryFileSha256!==inventoryFileSha256)errors.push(`INVENTORY_HASH_MISMATCH:${id}`);
  if(e.packageManifestsSha256!==manifestDigest)errors.push(`MANIFEST_HASH_MISMATCH:${id}`);
  if(!["SUBMITTED","APPROVED","REJECTED","SUPERSEDED"].includes(e.status))errors.push(`CHAIN_STATUS_INVALID:${id}`);
  if(!e.actor||!e.role||!e.changeReference||!e.recordedAt)errors.push(`CHAIN_ACTOR_FIELDS_MISSING:${id}`);
  const {entrySha256,...payload}=e;
  const expected=sha(JSON.stringify(payload));
  if(e.entrySha256!==expected)errors.push(`ENTRY_HASH_MISMATCH:${id}`);
  previous=e.entrySha256||"INVALID";
 }
 return {status:errors.length?"BLOCKED":"CHAIN_INTEGRITY_PASS_PENDING_IDENTITY_VERIFICATION",errors,verifiedEntries:chain.length,headSha256:previous,
  assurance:"HASH_CHAIN_INTEGRITY_ONLY_NOT_A_DIGITAL_SIGNATURE_OR_IDENTITY_PROOF"};
}
export function auditP196({root=".",now="2026-11-27T00:00:00.000Z"}={}){
 const inventoryPath=path.join(root,"artifacts/p182-dependency-review-inventory.json");
 const ledgerPath=path.join(root,"artifacts/p196-dependency-decision-ledger.json");
 const chainPath=path.join(root,"artifacts/p196-approval-chain.json");
 const exceptionsPath=path.join(root,"artifacts/p196-dependency-exceptions.json");
 if(!fs.existsSync(inventoryPath)||!fs.existsSync(ledgerPath))return {status:"BLOCKED",blockers:["P182_INVENTORY_OR_P196_LEDGER_MISSING"]};
 const inventory=JSON.parse(fs.readFileSync(inventoryPath,"utf8")),ledger=JSON.parse(fs.readFileSync(ledgerPath,"utf8"));
 const invHash=sha256File(inventoryPath),manifestDigest=currentManifestDigest(root),ledgerHash=sha256File(ledgerPath);
 const decisions=validateDecisionLedger({ledger,inventory,inventoryFileSha256:invHash,manifestDigest});
 const exceptions=validateExceptions({exceptions:fs.existsSync(exceptionsPath)?JSON.parse(fs.readFileSync(exceptionsPath,"utf8")):[],decisionLedgerSha256:ledgerHash,now});
 const chain=validateApprovalChain({chain:fs.existsSync(chainPath)?JSON.parse(fs.readFileSync(chainPath,"utf8")):[],ledgerSha256:ledgerHash,inventoryFileSha256:invHash,manifestDigest});
 return {phase:"P196",status:decisions.status==="BLOCKED"||exceptions.status==="BLOCKED"||chain.status==="BLOCKED"?"BLOCKED":"OWNER_REVIEW_PENDING",
  bindings:{inventoryFileSha256:invHash,manifestDigest,ledgerSha256:ledgerHash},
  decisionLedger:decisions,exceptions,approvalChain:chain,
  execution:{registryAccess:false,lockfileWrite:false,installation:false,build:false}};
}
