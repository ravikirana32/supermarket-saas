import crypto from "node:crypto";
import path from "node:path";
export const ACTIONS=["evidence.submit","evidence.read","evidence.review","evidence.approve","evidence.revoke","decision.submit","decision.approve","release.signoff","dashboard.read","audit.read"];
export const ROLE_PERMISSIONS={
 "evidence-contributor":["evidence.submit","evidence.read"],
 "evidence-reviewer":["evidence.read","evidence.review","dashboard.read"],
 "release-approver":["evidence.read","evidence.approve","decision.approve","release.signoff","dashboard.read"],
 "release-auditor":["evidence.read","audit.read","dashboard.read"],
 "release-admin":["evidence.submit","evidence.read","evidence.review","evidence.approve","evidence.revoke","decision.submit","decision.approve","release.signoff","dashboard.read","audit.read"]
};
const sha=s=>crypto.createHash("sha256").update(s).digest("hex");
const safePath=p=>typeof p==="string"&&p.length>0&&!path.isAbsolute(p)&&!p.split(/[\\/]/).includes("..")&&!p.includes("\0");
export function authorize({actor,action,resource,policy={},now=Date.now()}){
 const errors=[];
 if(!actor?.id||!actor?.role)errors.push("ACTOR_IDENTITY_REQUIRED");
 if(!ACTIONS.includes(action))errors.push("ACTION_UNKNOWN");
 const allowed=ROLE_PERMISSIONS[actor?.role]||[];
 if(!allowed.includes(action))errors.push("ROLE_PERMISSION_DENIED");
 if(actor?.active===false)errors.push("ACTOR_INACTIVE");
 if(policy.mfaRequired?.includes(action)&&actor?.mfaVerified!==true)errors.push("MFA_REQUIRED");
 if(policy.tenantScoped&&resource?.tenantId!==actor?.tenantId)errors.push("TENANT_SCOPE_MISMATCH");
 if(action==="evidence.approve"||action==="decision.approve"||action==="release.signoff"){
  if(resource?.submittedBy&&resource.submittedBy===actor?.id)errors.push("SEPARATION_OF_DUTIES_SELF_APPROVAL");
  if(resource?.createdBy&&resource.createdBy===actor?.id)errors.push("SEPARATION_OF_DUTIES_CREATOR_APPROVAL");
 }
 if(resource?.expiresAt&&Date.parse(resource.expiresAt)<=now)errors.push("RESOURCE_EXPIRED");
 return {allowed:errors.length===0,errors,actorId:actor?.id||null,action};
}
export function validateEvidenceReference(ref){
 const errors=[];
 if(!ref?.id||typeof ref.id!=="string")errors.push("REFERENCE_ID_REQUIRED");
 if(!safePath(ref?.objectKey))errors.push("OBJECT_KEY_UNSAFE");
 if(!ref?.sha256||!/^[a-f0-9]{64}$/.test(ref.sha256))errors.push("SHA256_INVALID");
 if(!Number.isInteger(ref?.bytes)||ref.bytes<0)errors.push("BYTE_SIZE_INVALID");
 if(!ref?.mediaType||typeof ref.mediaType!=="string")errors.push("MEDIA_TYPE_REQUIRED");
 if(!ref?.submittedBy||!ref?.submittedAt)errors.push("SUBMITTER_METADATA_REQUIRED");
 if(ref?.retentionUntil&&!Number.isFinite(Date.parse(ref.retentionUntil)))errors.push("RETENTION_DATE_INVALID");
 return {valid:errors.length===0,errors};
}
export function createEvidenceReference({id,objectKey,bytes,mediaType,submittedBy,submittedAt,retentionUntil,contentDigest}){
 const ref={id,objectKey,bytes,mediaType,submittedBy,submittedAt,retentionUntil:retentionUntil||null,sha256:contentDigest};
 const check=validateEvidenceReference(ref);
 if(!check.valid)throw new Error(check.errors.join(","));
 return {...ref,referenceDigest:sha(JSON.stringify(ref))};
}
export function validateEvidenceStoreAdapter(adapter){
 const required=["put","getMetadata","openReadStream","deleteOrTombstone","health"];
 const missing=required.filter(k=>typeof adapter?.[k]!=="function");
 return {valid:missing.length===0,missing};
}
export function evidenceStoreContract(){
 return {version:1,methods:{
  put:"put({objectKey,bytes,sha256,mediaType,metadata,retentionUntil,ifAbsent:true}) -> immutable object receipt",
  getMetadata:"getMetadata(objectKey) -> sha256, bytes, mediaType, createdAt, retentionUntil, versionId",
  openReadStream:"openReadStream(objectKey,versionId) -> read-only stream",
  deleteOrTombstone:"deleteOrTombstone(objectKey,reason,actor) -> retention-policy-aware tombstone; hard deletion only when permitted",
  health:"health() -> provider, availability, encryption, retention and immutability capabilities"
 },requirements:["server-side encryption at rest","TLS in transit","immutable/versioned objects","least-privilege credentials","retention and legal-hold support","audit every read/write/revoke","no public object access","provider-specific credentials supplied only at runtime"]};
}
export function buildDashboard(remediation,now=Date.now()){
 const decisions=remediation.decisionChecks||[],evidence=remediation.evidenceChecks||[];
 const all=[...evidence.map(x=>({kind:"EVIDENCE",id:x.id,label:x.label,status:x.status,errors:x.errors||[]})),...decisions.map(x=>({kind:"DECISION",id:x.id,label:x.label,status:x.status,errors:x.errors||[]}))];
 const statusCounts={};for(const x of all)statusCounts[x.status]=(statusCounts[x.status]||0)+1;
 const nextActions=all.filter(x=>x.status!=="VERIFIED"&&x.status!=="APPROVED").map(x=>({kind:x.kind,id:x.id,label:x.label,status:x.status,action:x.kind==="EVIDENCE"?"Submit and verify evidence":"Obtain authorized owner decision"}));
 return {schemaVersion:1,generatedAt:new Date(now).toISOString(),readiness:remediation.summary.readiness,blockerCount:remediation.summary.blockerCount,inheritedP200Blockers:remediation.summary.inheritedP200Blockers,statusCounts,items:all,nextActions,releaseGate:{ready:remediation.summary.readiness==="READY"&&remediation.summary.blockerCount===0,requiresZeroBlockers:true}};
}
export function validateDashboard(d){
 const errors=[];
 if(d?.releaseGate?.ready&&((d.blockerCount||0)!==0||d.readiness!=="READY"))errors.push("READY_WITH_BLOCKERS");
 if(d?.nextActions?.length!==(d?.items||[]).filter(x=>x.status!=="VERIFIED"&&x.status!=="APPROVED").length)errors.push("NEXT_ACTIONS_MISMATCH");
 return {valid:errors.length===0,errors};
}
