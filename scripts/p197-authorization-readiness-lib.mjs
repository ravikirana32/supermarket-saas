import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
const hash=b=>crypto.createHash("sha256").update(b).digest("hex");
export const fileHash=p=>hash(fs.readFileSync(p));
const manifestPaths=["package.json","backend/api/package.json","apps/superadmin/package.json","apps/storefront/package.json","apps/pos-desktop/package.json","apps/customer-mobile/package.json"];
export function manifestDigest(root="."){
 return hash(manifestPaths.map(p=>`${p}  ${fileHash(path.join(root,p))}`).join("\n")+"\n");
}
export function validateFreshness({evidence,expectedBindings,now="2026-11-27T00:00:00.000Z",maxAgeDays=90}){
 const errors=[],warnings=[];
 if(!evidence||typeof evidence!=="object")return {status:"BLOCKED",errors:["EVIDENCE_MISSING"],warnings};
 for(const [key,value] of Object.entries(expectedBindings))if(evidence[key]!==value)errors.push(`STALE_BINDING:${key}`);
 if(typeof evidence.reviewedAt!=="string"||!Number.isFinite(Date.parse(evidence.reviewedAt)))errors.push("REVIEWED_AT_INVALID");
 else{
  const age=(Date.parse(now)-Date.parse(evidence.reviewedAt))/86400000;
  if(age<0)errors.push("REVIEWED_AT_IN_FUTURE");
  else if(age>maxAgeDays)errors.push("APPROVAL_STALE");
 }
 if(evidence.expiresAt){
  if(!Number.isFinite(Date.parse(evidence.expiresAt)))errors.push("EXPIRY_INVALID");
  else if(Date.parse(evidence.expiresAt)<=Date.parse(now))errors.push("APPROVAL_EXPIRED");
 }
 if(evidence.status==="REVOKED")errors.push("APPROVAL_REVOKED");
 if(evidence.status!=="APPROVED"&&evidence.status!=="REVOKED")errors.push("APPROVAL_NOT_ACTIVE");
 for(const k of ["reviewedBy","changeReference"])if(typeof evidence[k]!=="string"||!evidence[k].trim())errors.push(`REVIEW_FIELD_MISSING:${k}`);
 return {status:errors.length?"BLOCKED":"FRESH_APPROVAL_PASS",errors,warnings};
}
export function validateRevocations({records,now="2026-11-27T00:00:00.000Z",knownEvidenceIds=[]}){
 const errors=[],seen=new Set();
 if(!Array.isArray(records))return {status:"BLOCKED",errors:["REVOCATION_LOG_NOT_ARRAY"],activeRevocations:0};
 for(const r of records){
  if(!r.revocationId||seen.has(r.revocationId))errors.push("REVOCATION_ID_MISSING_OR_DUPLICATE");
  seen.add(r.revocationId);
  for(const k of ["evidenceId","reason","revokedBy","revokedAt","changeReference"])if(typeof r[k]!=="string"||!r[k].trim())errors.push(`REVOCATION_FIELD_MISSING:${r.revocationId}:${k}`);
  if(!knownEvidenceIds.includes(r.evidenceId))errors.push(`UNKNOWN_EVIDENCE_ID:${r.evidenceId}`);
  if(!Number.isFinite(Date.parse(r.revokedAt||""))||Date.parse(r.revokedAt)>Date.parse(now))errors.push(`REVOCATION_TIMESTAMP_INVALID:${r.revocationId}`);
 }
 return {status:errors.length?"BLOCKED":"REVOCATION_LOG_VALID",errors,activeRevocations:records.length,revokedEvidenceIds:[...new Set(records.map(x=>x.evidenceId))]};
}
export function buildAuthorizationReadiness({root=".",now="2026-11-27T00:00:00.000Z",maxAgeDays=90}={}){
 const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),"utf8"));
 const exists=p=>fs.existsSync(path.join(root,p));
 const blockers=[],checks={};
 const invPath="artifacts/p182-dependency-review-inventory.json",ledgerPath="artifacts/p196-dependency-decision-ledger.json";
 const p182Path="artifacts/p182-dependency-review-approval.json",chainPath="artifacts/p196-approval-chain.json";
 const p190Template="artifacts/p190-lockfile-generation-authorization-template.json";
 const p180Evidence="artifacts/p180-lockfile-approval-evidence.json";
 if(!exists(invPath)||!exists(ledgerPath))return {phase:"P197",status:"BLOCKED",blockers:["P182_INVENTORY_OR_P196_LEDGER_MISSING"],checks};
 const inventory=read(invPath),ledger=read(ledgerPath),invHash=fileHash(path.join(root,invPath));
 const md=manifestDigest(root),ledgerHash=fileHash(path.join(root,ledgerPath));
 checks.manifestFreshness=ledger.packageManifestsSha256===md;
 if(!checks.manifestFreshness)blockers.push("P196_LEDGER_MANIFEST_BINDING_STALE");
 checks.inventoryFreshness=ledger.inventoryFileSha256===invHash&&ledger.inventorySemanticSha256===inventory.inventorySha256;
 if(!checks.inventoryFreshness)blockers.push("P196_LEDGER_INVENTORY_BINDING_STALE");
 checks.dependencyDecisions=Array.isArray(ledger.decisions)&&ledger.decisions.length===inventory.sharedDependencySpecDrifts.length&&ledger.decisions.every(x=>x.decisionStatus==="APPROVED"&&x.approvedSpecifier&&x.approvedVersion&&x.owner&&x.changeReference&&x.decidedAt);
 if(!checks.dependencyDecisions)blockers.push("DEPENDENCY_DECISIONS_NOT_APPROVED");
 const p182=exists(p182Path)?read(p182Path):null;
 checks.p182ApprovalPresent=!!p182;
 if(!p182)blockers.push("P182_OWNER_APPROVAL_MISSING");
 else{
  const fresh=validateFreshness({evidence:{...p182,status:p182.reviewStatus==="approved"?"APPROVED":p182.reviewStatus,reviewedAt:p182.reviewedAt,reviewedBy:p182.reviewedBy,changeReference:p182.changeReference,inventoryFileSha256:p182.inventoryFileSha256||p182.inventorySha256},expectedBindings:{inventoryFileSha256:invHash},now,maxAgeDays});
  checks.p182Freshness=fresh;
  if(fresh.status!=="FRESH_APPROVAL_PASS")blockers.push(...fresh.errors.map(x=>`P182_${x}`));
 }
 const chain=exists(chainPath)?read(chainPath):[];
 checks.approvalChainPresent=Array.isArray(chain)&&chain.length>0;
 if(!checks.approvalChainPresent)blockers.push("P196_APPROVAL_CHAIN_EMPTY");
 const revPath="artifacts/p197-revocation-log.json",rev=exists(revPath)?read(revPath):[];
 checks.revocations=validateRevocations({records:rev,now,knownEvidenceIds:["P182","P180","P190","P196"]});
 if(checks.revocations.status!=="REVOCATION_LOG_VALID")blockers.push(...checks.revocations.errors);
 if(checks.revocations.revokedEvidenceIds?.length)blockers.push("REQUIRED_EVIDENCE_REVOKED");
 const template=exists(p190Template)?read(p190Template):null;
 checks.p190AuthorizationTemplatePending=!!template&&template.status==="PENDING_OWNER_AUTHORIZATION"&&template.networkAccessApproved===false&&template.lockfileOverwriteApproved===false&&template.rollbackPlanConfirmed===false;
 if(!checks.p190AuthorizationTemplatePending)blockers.push("P190_TEMPLATE_INVALID_OR_MISSING");
 checks.p180ApprovalPresent=exists(p180Evidence);
 if(!checks.p180ApprovalPresent)blockers.push("P180_OWNER_LOCKFILE_APPROVAL_MISSING");
 checks.realLockfilePresent=exists("pnpm-lock.yaml");
 if(!checks.realLockfilePresent)blockers.push("REAL_PNPM_LOCKFILE_MISSING");
 return {phase:"P197",status:blockers.length?"BLOCKED":"AUTHORIZATION_EVIDENCE_READY_FOR_FINAL_OWNER_REVIEW",evaluatedAt:now,maxApprovalAgeDays:maxAgeDays,
  bindings:{inventoryFileSha256:invHash,packageManifestsSha256:md,decisionLedgerSha256:ledgerHash},
  checks,blockers:[...new Set(blockers)],
  execution:{registryAccess:false,lockfileWrite:false,installation:false,build:false},
  note:"Readiness is evidence validation only. It does not grant authority to access a registry, write a lockfile, install dependencies or build."};
}
