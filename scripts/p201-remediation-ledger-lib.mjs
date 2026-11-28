import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
const sha=s=>crypto.createHash("sha256").update(s).digest("hex");
const safeRel=p=>typeof p==="string"&&p.length>0&&!path.isAbsolute(p)&&!p.split(/[\\/]/).includes("..")&&!p.includes("\0");
export const REQUIRED_DECISIONS=[
 {id:"dependency-drift",label:"Approve or reject shared dependency version drift"},
 {id:"lockfile-generation",label:"Authorize lockfile-only generation using pinned pnpm"},
 {id:"frozen-install",label:"Authorize frozen installation with lifecycle scripts disabled"},
 {id:"workspace-build",label:"Authorize workspace build and artifact capture"},
 {id:"release-signoff",label:"Approve final release handoff"}
];
export const REQUIRED_EVIDENCE=[
 {id:"pnpm-lockfile",label:"Committed pnpm lockfile",kind:"lockfile"},
 {id:"generation-receipt",label:"Lockfile generation receipt",kind:"generation"},
 {id:"frozen-install-receipt",label:"Frozen install receipt",kind:"install"},
 {id:"workspace-build-receipts",label:"Workspace build receipts",kind:"build"},
 {id:"package-inventory",label:"Observed package inventory",kind:"inventory"},
 {id:"artifact-manifest",label:"Build artifact manifest and hashes",kind:"artifact"},
 {id:"security-review",label:"Security and license review",kind:"security"}
];
export function hashRecord(record){const clean={...record};delete clean.hash;return sha(JSON.stringify(clean));}
export function validateDecision(d,now=Date.now()){
 const errors=[];
 if(!REQUIRED_DECISIONS.some(x=>x.id===d?.decisionId)) errors.push("DECISION_ID_UNKNOWN");
 if(!["APPROVED","REJECTED","REVOKED","EXPIRED","PENDING"].includes(d?.status)) errors.push("DECISION_STATUS_INVALID");
 if(d?.status==="APPROVED"||d?.status==="REJECTED"){
  if(typeof d.actor!=="string"||!d.actor.trim()) errors.push("DECISION_ACTOR_REQUIRED");
  if(!d.decisionAt||!Number.isFinite(Date.parse(d.decisionAt))) errors.push("DECISION_TIMESTAMP_REQUIRED");
  if(!d.scopeDigest||!/^[a-f0-9]{64}$/.test(d.scopeDigest)) errors.push("DECISION_SCOPE_DIGEST_REQUIRED");
  if(!d.rationale||!d.rationale.trim()) errors.push("DECISION_RATIONALE_REQUIRED");
  if(!d.expiresAt||!Number.isFinite(Date.parse(d.expiresAt))) errors.push("DECISION_EXPIRY_REQUIRED");
  if(d.expiresAt&&Date.parse(d.expiresAt)<=now) errors.push("DECISION_EXPIRED");
 }
 if(d?.status==="REVOKED"&&(!d.revokedAt||!d.revokedBy||!d.revocationReason)) errors.push("REVOCATION_METADATA_REQUIRED");
 return {valid:errors.length===0,errors};
}
export function validateEvidence(e,root,now=Date.now()){
 const errors=[];
 if(!REQUIRED_EVIDENCE.some(x=>x.id===e?.evidenceId)) errors.push("EVIDENCE_ID_UNKNOWN");
 if(!safeRel(e?.path)) errors.push("EVIDENCE_PATH_UNSAFE");
 let full=null;
 if(safeRel(e?.path)){full=path.resolve(root,e.path);if(!full.startsWith(path.resolve(root)+path.sep)) errors.push("EVIDENCE_PATH_ESCAPE");}
 if(!e?.sha256||!/^[a-f0-9]{64}$/.test(e.sha256)) errors.push("EVIDENCE_HASH_INVALID");
 if(!Number.isInteger(e?.bytes)||e.bytes<0) errors.push("EVIDENCE_SIZE_INVALID");
 if(!e?.submittedAt||!Number.isFinite(Date.parse(e.submittedAt))) errors.push("EVIDENCE_TIMESTAMP_INVALID");
 if(e?.expiresAt&&(!Number.isFinite(Date.parse(e.expiresAt))||Date.parse(e.expiresAt)<=now)) errors.push("EVIDENCE_EXPIRED");
 if(e?.status==="REVOKED"&&(!e.revokedAt||!e.revokedBy||!e.revocationReason)) errors.push("EVIDENCE_REVOCATION_METADATA_REQUIRED");
 if(full&&fs.existsSync(full)&&fs.statSync(full).isFile()){
  const b=fs.readFileSync(full);
  if(sha(b)!==e.sha256) errors.push("EVIDENCE_HASH_MISMATCH");
  if(b.length!==e.bytes) errors.push("EVIDENCE_SIZE_MISMATCH");
 }else if(e?.status==="SUBMITTED") errors.push("EVIDENCE_FILE_MISSING");
 return {valid:errors.length===0,errors};
}
export function validateHashChain(records){
 const errors=[];let previous="GENESIS";
 records.forEach((r,i)=>{
  if(r.previousHash!==previous) errors.push(`CHAIN_PREVIOUS_HASH_MISMATCH_${i}`);
  if(r.hash!==hashRecord(r)) errors.push(`CHAIN_RECORD_HASH_MISMATCH_${i}`);
  previous=r.hash;
 });
 return {valid:errors.length===0,errors,head:previous};
}
export function buildRemediation(root,decisions=[],evidence=[],now=Date.now()){
 const matrixPath=path.join(root,"artifacts/p200-release-evidence-matrix.json");
 const matrix=JSON.parse(fs.readFileSync(matrixPath,"utf8"));
 const decisionChecks=REQUIRED_DECISIONS.map(req=>{
  const rows=decisions.filter(d=>d.decisionId===req.id).sort((a,b)=>Date.parse(b.decisionAt||b.createdAt||0)-Date.parse(a.decisionAt||a.createdAt||0));
  const latest=rows[0]||null;
  const validation=latest?validateDecision(latest,now):{valid:false,errors:["DECISION_NOT_RECORDED"]};
  const status=!latest?"PENDING":latest.status==="REVOKED"?"REVOKED":latest.status==="EXPIRED"||Date.parse(latest.expiresAt||0)<=now?"EXPIRED":latest.status;
  return {...req,status,latestDecision:latest?.id||null,valid:!!latest&&validation.valid,errors:validation.errors};
 });
 const evidenceChecks=REQUIRED_EVIDENCE.map(req=>{
  const rows=evidence.filter(e=>e.evidenceId===req.id).sort((a,b)=>Date.parse(b.submittedAt||0)-Date.parse(a.submittedAt||0));
  const latest=rows[0]||null;
  const validation=latest?validateEvidence(latest,root,now):{valid:false,errors:["EVIDENCE_NOT_SUBMITTED"]};
  const status=!latest?"MISSING":latest.status==="REVOKED"?"REVOKED":validation.valid?"VERIFIED":"INVALID";
  return {...req,status,latestEvidence:latest?.id||null,valid:!!latest&&validation.valid,errors:validation.errors};
 });
 const unresolvedMatrix=matrix.blockers.length;
 const decisionsOk=decisionChecks.every(x=>x.status==="APPROVED"&&x.valid);
 const evidenceOk=evidenceChecks.every(x=>x.status==="VERIFIED"&&x.valid);
 const blockers=[
  ...decisionChecks.filter(x=>!x.valid||x.status!=="APPROVED").map(x=>({type:"DECISION",id:x.id,status:x.status,errors:x.errors})),
  ...evidenceChecks.filter(x=>!x.valid||x.status!=="VERIFIED").map(x=>({type:"EVIDENCE",id:x.id,status:x.status,errors:x.errors})),
  ...matrix.blockers.map(x=>({type:"P200_MATRIX",...x}))
 ];
 return {schemaVersion:1,phase:"P201",baseline:"P200",generatedAt:new Date(now).toISOString(),decisionChecks,evidenceChecks,summary:{decisionCount:decisionChecks.length,approvedDecisionCount:decisionChecks.filter(x=>x.status==="APPROVED"&&x.valid).length,evidenceCount:evidenceChecks.length,verifiedEvidenceCount:evidenceChecks.filter(x=>x.status==="VERIFIED").length,inheritedP200Blockers:unresolvedMatrix,blockerCount:blockers.length,readiness:decisionsOk&&evidenceOk&&unresolvedMatrix===0?"READY":"BLOCKED"},blockers};
}
export function appendChain(records,entry){
 const prior=records.at(-1)?.hash||"GENESIS";
 const record={...entry,previousHash:prior};
 record.hash=hashRecord(record);
 return [...records,record];
}
