import crypto from "node:crypto";
import { STATES, transitionEvidence } from "./p203-evidence-lifecycle-lib.mjs";
const hash = v => crypto.createHash("sha256").update(typeof v==="string"?v:canonical(v)).digest("hex");
const canonical = v => {
 if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
 if (v && typeof v==="object") return `{${Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+canonical(v[k])).join(",")}}`;
 return JSON.stringify(v);
};
const forbidden = /(?:password|secret|token|authorization|cookie|credential|private.?key)/i;
export function validateUpload(input, limits={}) {
 const errors=[];
 if(!input||typeof input!=="object") return {valid:false,errors:["UPLOAD_REQUIRED"]};
 if(typeof input.objectKey!=="string"||!input.objectKey.trim()||input.objectKey.startsWith("/")||input.objectKey.split("/").includes("..")) errors.push("OBJECT_KEY_INVALID");
 if(!Number.isSafeInteger(input.bytes)||input.bytes<1||(input.bytes>(limits.maxBytes??25*1024*1024))) errors.push("BYTE_SIZE_INVALID");
 if(typeof input.sha256!=="string"||!/^[a-f0-9]{64}$/i.test(input.sha256)) errors.push("SHA256_INVALID");
 if(typeof input.mediaType!=="string"||! /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(input.mediaType)) errors.push("MEDIA_TYPE_INVALID");
 if(input.metadata && (typeof input.metadata!=="object"||Array.isArray(input.metadata))) errors.push("METADATA_INVALID");
 if(input.metadata && Object.keys(input.metadata).some(k=>forbidden.test(k))) errors.push("SENSITIVE_METADATA_KEY");
 return {valid:!errors.length,errors};
}
export function createStorageAdapterBoundary(provider, policy={}) {
 const required=["health","put","getMetadata","openReadStream","deleteOrTombstone"];
 const missing=required.filter(k=>typeof provider?.[k]!=="function");
 if(missing.length) throw new Error("PROVIDER_CONTRACT_INCOMPLETE:"+missing.join(","));
 return Object.freeze({
  async health(){const h=await provider.health();return {available:h?.available===true,encryptionAtRest:h?.encryptionAtRest===true,tlsInTransit:h?.tlsInTransit===true,immutableVersioning:h?.immutableVersioning===true,leastPrivilege:h?.leastPrivilege===true,retentionPolicy:h?.retentionPolicy===true,legalHold:h?.legalHold===true,privateAccess:h?.privateAccess===true,auditedReadsWrites:h?.auditedReadsWrites===true};},
  async put(input){
   const v=validateUpload(input,policy);if(!v.valid) throw new Error("UPLOAD_REJECTED:"+v.errors.join(","));
   if(input.ifAbsent!==true) throw new Error("IMMUTABLE_CREATE_REQUIRED");
   const receipt=await provider.put({...input,ifAbsent:true});
   if(!receipt?.versionId||receipt.sha256!==input.sha256||receipt.bytes!==input.bytes) throw new Error("PROVIDER_RECEIPT_MISMATCH");
   return Object.freeze({objectKey:input.objectKey,versionId:String(receipt.versionId),sha256:receipt.sha256,bytes:receipt.bytes,mediaType:input.mediaType,createdAt:receipt.createdAt??null});
  },
  async getMetadata(key,versionId){const m=await provider.getMetadata(key,versionId);if(!m)return null;return {objectKey:key,versionId:String(m.versionId),sha256:m.sha256,bytes:m.bytes,mediaType:m.mediaType??null,retentionUntil:m.retentionUntil??null,legalHold:m.legalHold===true};},
  async openReadStream(key,versionId){if(!key||!versionId)throw new Error("VERSION_REQUIRED");return provider.openReadStream(key,versionId);},
  async deleteOrTombstone(key,versionId,reason,actorId){if(!key||!versionId||!reason?.trim()||!actorId)throw new Error("TOMBSTONE_CONTEXT_REQUIRED");const m=await provider.getMetadata(key,versionId);if(!m) return {status:"NOT_FOUND"};if(m.legalHold===true) return {status:"RETAINED",reason:"LEGAL_HOLD"};return provider.deleteOrTombstone(key,versionId,reason,actorId);}
 });
}
function redact(value, depth=0) {
 if(depth>8)return "[TRUNCATED]";
 if(Array.isArray(value))return value.slice(0,100).map(x=>redact(x,depth+1));
 if(value&&typeof value==="object"){const out={};for(const [k,v] of Object.entries(value).slice(0,100))out[k]=forbidden.test(k)?"[REDACTED]":redact(v,depth+1);return out;}
 if(typeof value==="string")return value.length>2000?value.slice(0,2000):value;
 return value;
}
export class AppendOnlyAuditLedger {
 #events=[];
 append(event){
  for(const k of ["tenantId","actorId","action","resourceId","at","outcome"])if(!event?.[k])throw new Error("AUDIT_FIELD_REQUIRED:"+k);
  if(!["SUCCESS","DENIED","FAILED","PENDING"].includes(event.outcome))throw new Error("AUDIT_OUTCOME_INVALID");
  const safe={tenantId:String(event.tenantId),actorId:String(event.actorId),action:String(event.action),resourceId:String(event.resourceId),at:String(event.at),outcome:event.outcome,requestId:event.requestId?String(event.requestId):null,details:redact(event.details??{})};
  const previousHash=this.#events.at(-1)?.hash??"GENESIS";
  const entry={sequence:this.#events.length+1,previousHash,event:safe,hash:hash({sequence:this.#events.length+1,previousHash,event:safe})};
  this.#events.push(Object.freeze(entry));return entry;
 }
 list(){return this.#events.map(e=>structuredClone(e));}
 verify(){let previous="GENESIS";for(let i=0;i<this.#events.length;i++){const e=this.#events[i];if(e.sequence!==i+1||e.previousHash!==previous||e.hash!==hash({sequence:e.sequence,previousHash:e.previousHash,event:e.event}))return {valid:false,failedSequence:e.sequence};previous=e.hash;}return {valid:true,count:this.#events.length,head:previous};}
}
export function createIdentityBoundary({issuer,audience,verifyAuthorization}={}) {
 return function authorize(input,requiredPermission,tenantId){
  if(!input||input.signatureVerified!==true||input.issuer!==issuer||input.audience!==audience||!input.subject||input.exp*1000<=Date.now()||input.active!==true)return {allowed:false,reason:"IDENTITY_NOT_VERIFIED"};
  if(!input.tenantId||input.tenantId!==tenantId)return {allowed:false,reason:"TENANT_SCOPE_DENIED"};
  if(typeof verifyAuthorization!=="function"||verifyAuthorization(input,requiredPermission)!==true)return {allowed:false,reason:"PERMISSION_DENIED"};
  return {allowed:true,actor:{id:input.subject,tenantId:input.tenantId,role:input.role,mfaVerified:input.mfaVerified===true}};
 };
}
export class EvidenceWorkflow {
 #records=new Map();#idempotency=new Map();#audit;
 constructor({storage,audit=new AppendOnlyAuditLedger(),now=()=>new Date().toISOString()}={}){if(!storage)throw new Error("STORAGE_REQUIRED");this.storage=storage;this.#audit=audit;this.now=now;}
 get audit(){return this.#audit;}
 async upload({recordId,tenantId,actor,upload,bytes,requestId}){
  if(!actor?.id||actor.tenantId!==tenantId)throw new Error("TENANT_SCOPE_DENIED");
  const idem=`${tenantId}:${requestId}`;if(requestId&&this.#idempotency.has(idem))return this.#idempotency.get(idem);
  if(this.#records.has(recordId))throw new Error("RECORD_ALREADY_EXISTS");
  const receipt=await this.storage.put({...upload,ifAbsent:true});
  const record={id:recordId,tenantId,submittedBy:actor.id,status:"DRAFT",reference:{objectKey:receipt.objectKey,versionId:receipt.versionId,sha256:receipt.sha256,bytes:receipt.bytes,mediaType:receipt.mediaType},history:[],version:1,createdAt:this.now(),updatedAt:this.now()};
  this.#records.set(recordId,record);this.#audit.append({tenantId,actorId:actor.id,action:"EVIDENCE_UPLOADED",resourceId:recordId,at:this.now(),outcome:"SUCCESS",requestId,details:{objectKey:receipt.objectKey,versionId:receipt.versionId,sha256:receipt.sha256}});
  const result=structuredClone(record);if(requestId)this.#idempotency.set(idem,result);return result;
 }
 transition({recordId,to,actor,reason,expectedVersion,requestId}){
  const record=this.#records.get(recordId);if(!record)throw new Error("EVIDENCE_NOT_FOUND");
  if(actor?.tenantId!==record.tenantId)throw new Error("TENANT_SCOPE_DENIED");
  const idem=requestId?`${record.tenantId}:${requestId}`:null;if(idem&&this.#idempotency.has(idem))return structuredClone(this.#idempotency.get(idem));
  if(expectedVersion!==record.version)throw new Error("VERSION_CONFLICT");
  if(to==="SUPERSEDED"&&!["release-approver","release-admin"].includes(actor?.role))throw new Error("SUPERSEDER_ROLE_REQUIRED");
  const result=transitionEvidence(record,to,actor,{reason,tenantScoped:true,at:this.now()});
  if(!result.valid)throw new Error("TRANSITION_REJECTED:"+result.errors.join(","));
  const next={...result.record,version:record.version+1};this.#records.set(recordId,next);
  this.#audit.append({tenantId:record.tenantId,actorId:actor.id,action:"EVIDENCE_"+to,resourceId:recordId,at:this.now(),outcome:"SUCCESS",requestId,details:{from:record.status,to,version:next.version,reason}});
  if(idem)this.#idempotency.set(idem,structuredClone(next));return structuredClone(next);
 }
 get(recordId){const r=this.#records.get(recordId);return r?structuredClone(r):null;}
 list(){return [...this.#records.values()].map(structuredClone);}
 reconcile(){
  const findings=[];
  for(const r of this.#records.values()){
   const m=this.storage.getMetadata?null:null;
   if(!r.reference?.versionId||!r.reference?.sha256||!Number.isSafeInteger(r.reference?.bytes))findings.push({recordId:r.id,code:"REFERENCE_METADATA_INCOMPLETE"});
   if(!STATES.includes(r.status))findings.push({recordId:r.id,code:"UNKNOWN_LIFECYCLE_STATE"});
  }
  return {checked:this.#records.size,findings};
 }
}
export function reconcileEvidence({records=[],providerMetadata=[],auditEvents=[],now=Date.now(),staleAfterMs=7*86400000}={}){
 const metadata=new Map(providerMetadata.map(x=>[`${x.objectKey}:${x.versionId}`,x]));
 const findings=[];
 for(const r of records){
  const ref=r.reference??{},m=metadata.get(`${ref.objectKey}:${ref.versionId}`);
  if(!m)findings.push({recordId:r.id,code:"PROVIDER_OBJECT_MISSING"});
  else if(m.sha256!==ref.sha256||m.bytes!==ref.bytes)findings.push({recordId:r.id,code:"METADATA_HASH_OR_SIZE_MISMATCH"});
  if(r.status==="IN_REVIEW"&&now-Date.parse(r.updatedAt)>staleAfterMs)findings.push({recordId:r.id,code:"STALE_REVIEW"});
  if(!STATES.includes(r.status))findings.push({recordId:r.id,code:"UNKNOWN_LIFECYCLE_STATE"});
 }
 const auditIds=new Set(auditEvents.map(e=>e.resourceId));
 for(const r of records)if(!auditIds.has(r.id))findings.push({recordId:r.id,code:"AUDIT_EVENT_MISSING"});
 return {checked:records.length,findings,healthy:findings.length===0};
}
export function buildP204Readiness({providerHealth={},identity={},auditVerification={valid:false},records=[],reconciliation={healthy:false}}={}){
 const missingProvider=["available","encryptionAtRest","tlsInTransit","immutableVersioning","leastPrivilege","retentionPolicy","legalHold","privateAccess","auditedReadsWrites"].filter(k=>providerHealth[k]!==true);
 const missingIdentity=["signatureVerified","issuerConfigured","audienceConfigured","expiryValidation","serverSideAuthorization","tenantScope"].filter(k=>identity[k]!==true);
 const ready=!missingProvider.length&&!missingIdentity.length&&auditVerification.valid===true&&reconciliation.healthy===true&&records.length>0;
 return {readiness:ready?"READY":"BLOCKED",provider:{missing:missingProvider},identity:{missing:missingIdentity},audit:{valid:auditVerification.valid===true,count:auditVerification.count??0},evidence:{count:records.length,reconciliationHealthy:reconciliation.healthy===true}};
}
