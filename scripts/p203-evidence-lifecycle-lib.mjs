import crypto from "node:crypto";
import {validateEvidenceReference} from "./p202-protected-evidence-access-lib.mjs";
export const STATES=["DRAFT","SUBMITTED","IN_REVIEW","APPROVED","REJECTED","REVOKED","SUPERSEDED"];
const FLOW={DRAFT:["SUBMITTED"],SUBMITTED:["IN_REVIEW","REVOKED"],IN_REVIEW:["APPROVED","REJECTED","REVOKED"],APPROVED:["REVOKED","SUPERSEDED"],REJECTED:["SUBMITTED","REVOKED"],REVOKED:[],SUPERSEDED:[]};
const roles=new Set(["evidence-contributor","evidence-reviewer","release-approver","release-auditor","release-admin"]);
const sha=s=>crypto.createHash("sha256").update(s).digest("hex");
export function mapIdentityClaims(c,config={}){
 const errors=[];if(!c||typeof c!=="object")return {valid:false,errors:["CLAIMS_REQUIRED"],actor:null};
 if(config.issuer&&c.iss!==config.issuer)errors.push("ISSUER_MISMATCH");
 if(config.audience&&!(Array.isArray(c.aud)?c.aud.includes(config.audience):c.aud===config.audience))errors.push("AUDIENCE_MISMATCH");
 if(!c.sub)errors.push("SUBJECT_REQUIRED");
 if(!c.exp||Number(c.exp)*1000<=Date.now())errors.push("TOKEN_EXPIRED_OR_MISSING");
 if(config.requireVerifiedEmail&&c.email_verified!==true)errors.push("EMAIL_NOT_VERIFIED");
 const role=config.roleMap?.[c.role]||c.role;if(!roles.has(role))errors.push("ROLE_NOT_MAPPED");
 const actor={id:c.sub||null,role,active:c.active!==false,tenantId:c.tenant_id||null,mfaVerified:c.mfa===true,issuer:c.iss||null};
 return {valid:!errors.length,errors,actor:errors.length?null:actor};
}
export function createEvidenceRecord({id,tenantId,submittedBy,reference,createdAt}){
 const v=validateEvidenceReference(reference);if(!id||!tenantId||!submittedBy||!v.valid)throw new Error(["EVIDENCE_RECORD_INVALID",...v.errors].join(":"));
 const at=createdAt||new Date().toISOString();return {id,tenantId,submittedBy,reference,status:"DRAFT",createdAt:at,updatedAt:at,history:[]};
}
export function transitionEvidence(record,to,actor,context={}){
 const errors=[];
 if(!record||!STATES.includes(record.status))errors.push("CURRENT_STATE_INVALID");
 if(!STATES.includes(to))errors.push("TARGET_STATE_INVALID");
 if(!actor?.id||!actor?.role)errors.push("ACTOR_REQUIRED");
 if(record?.status&&!FLOW[record.status]?.includes(to))errors.push("TRANSITION_NOT_ALLOWED");
 if(to==="SUBMITTED"&&!record?.reference)errors.push("REFERENCE_REQUIRED");
 if(to==="APPROVED"&&actor?.id===record?.submittedBy)errors.push("SUBMITTER_CANNOT_APPROVE");
 if(to==="APPROVED"&&!["release-approver","release-admin"].includes(actor?.role))errors.push("APPROVER_ROLE_REQUIRED");
 if(["IN_REVIEW","REJECTED"].includes(to)&&!["evidence-reviewer","release-admin"].includes(actor?.role))errors.push("REVIEWER_ROLE_REQUIRED");
 if(to==="REVOKED"&&actor?.role!=="release-admin")errors.push("REVOCATION_ADMIN_REQUIRED");
 if(context.tenantScoped&&record?.tenantId!==actor?.tenantId)errors.push("TENANT_SCOPE_MISMATCH");
 if(!context.reason?.trim())errors.push("TRANSITION_REASON_REQUIRED");
 if(errors.length)return {valid:false,errors,record};
 const event={from:record.status,to,actorId:actor.id,actorRole:actor.role,at:context.at||new Date().toISOString(),reason:context.reason,referenceDigest:record.reference?.referenceDigest||null};
 const next={...record,status:to,updatedAt:event.at,history:[...(record.history||[]),event]};
 next.recordDigest=sha(JSON.stringify({id:next.id,status:next.status,submittedBy:next.submittedBy,reference:next.reference,history:next.history}));
 return {valid:true,errors:[],record:next,event};
}
export async function conformanceCheck(adapter){
 const required=["put","getMetadata","openReadStream","deleteOrTombstone","health"],missing=required.filter(k=>typeof adapter?.[k]!=="function");
 if(missing.length)return {valid:false,checks:[],errors:missing.map(x=>"METHOD_MISSING:"+x)};
 const checks=[];const check=async(name,fn)=>{try{checks.push({name,status:await fn()?"PASS":"FAIL"});}catch(e){checks.push({name,status:"FAIL",error:e.message});}};
 const sha256=sha("ok"),key="p203-conformance/probe.json";let receipt;
 await check("health capabilities",async()=>{const h=await adapter.health();return h?.available===true&&h?.encryptionAtRest===true&&h?.immutable===true&&h?.privateAccess===true;});
 await check("conditional immutable put",async()=>{receipt=await adapter.put({objectKey:key,bytes:2,sha256,mediaType:"application/json",metadata:{purpose:"probe"},ifAbsent:true});return receipt?.sha256===sha256&&receipt?.bytes===2&&!!receipt?.versionId;});
 await check("metadata parity",async()=>{const m=await adapter.getMetadata(key);return m?.sha256===sha256&&m?.bytes===2&&!!m?.versionId;});
 await check("read stream",async()=>!!(await adapter.openReadStream(key,receipt?.versionId)));
 await check("retention-aware tombstone",async()=>["TOMBSTONED","RETAINED"].includes((await adapter.deleteOrTombstone(key,"probe","p203-conformance"))?.status));
 return {valid:checks.every(x=>x.status==="PASS"),checks,errors:checks.filter(x=>x.status!=="PASS").map(x=>x.name)};
}
export function buildOperationalAcceptance({adapter={},identity={},records=[],auditEvents=[]}){
 const missingCapabilities=["encryptionAtRest","tlsInTransit","immutableVersioning","leastPrivilege","retentionPolicy","legalHold","privateAccess","auditedReadsWrites"].filter(k=>adapter[k]!==true);
 const missingIdentity=["issuerConfigured","audienceConfigured","signatureValidation","expiryValidation","roleMapping","serverSideAuthorization"].filter(k=>identity[k]!==true);
 const auditValid=auditEvents.every(e=>e.actorId&&e.action&&e.at&&e.resourceId&&e.outcome);
 const counts={};for(const r of records)counts[r.status]=(counts[r.status]||0)+1;
 const ready=adapter.configured===true&&!missingCapabilities.length&&identity.configured===true&&!missingIdentity.length&&auditValid;
 return {adapter:{configured:adapter.configured===true,missingCapabilities},identity:{configured:identity.configured===true,missingControls:missingIdentity},lifecycle:{total:records.length,counts,invalidRecords:records.filter(r=>!STATES.includes(r.status)).length},audit:{eventCount:auditEvents.length,valid:auditValid},readiness:ready?"READY":"BLOCKED"};
}
