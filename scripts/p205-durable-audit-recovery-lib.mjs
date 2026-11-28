import crypto from "node:crypto";
const canonical=v=>{
 if(v===null||typeof v!=="object")return JSON.stringify(v);
 if(Array.isArray(v))return `[${v.map(canonical).join(",")}]`;
 return `{${Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+canonical(v[k])).join(",")}}`;
};
export const sha256=v=>crypto.createHash("sha256").update(typeof v==="string"?v:canonical(v)).digest("hex");
const required=["tenantId","actorId","action","resourceType","resourceId","occurredAt","outcome"];
export function normalizeAuditEvent(e){
 const errors=[];
 for(const k of required)if(e?.[k]===undefined||e[k]===null||String(e[k]).trim()==="")errors.push("FIELD_REQUIRED:"+k);
 if(!["SUCCESS","DENIED","FAILED","PENDING"].includes(e?.outcome))errors.push("OUTCOME_INVALID");
 if(e?.details&&typeof e.details!=="object")errors.push("DETAILS_INVALID");
 if(errors.length)throw new Error("AUDIT_EVENT_INVALID:"+errors.join(","));
 return {eventId:e.eventId??crypto.randomUUID(),tenantId:String(e.tenantId),actorId:String(e.actorId),action:String(e.action),resourceType:String(e.resourceType),resourceId:String(e.resourceId),occurredAt:new Date(e.occurredAt).toISOString(),outcome:e.outcome,requestId:e.requestId?String(e.requestId):null,correlationId:e.correlationId?String(e.correlationId):null,details:redact(e.details??{})};
}
const secretKey=/(?:password|secret|token|authorization|cookie|credential|private.?key)/i;
function redact(v,d=0){if(d>8)return "[TRUNCATED]";if(Array.isArray(v))return v.slice(0,100).map(x=>redact(x,d+1));if(v&&typeof v==="object"){const o={};for(const [k,x] of Object.entries(v).slice(0,100))o[k]=secretKey.test(k)?"[REDACTED]":redact(x,d+1);return o;}if(typeof v==="string")return v.length>4000?v.slice(0,4000):v;return v;}
export function buildAuditEnvelope(event,head){
 const normalized=normalizeAuditEvent(event),sequence=Number(head?.nextSequence??1),previousHash=head?.lastHash??"GENESIS";
 if(!Number.isSafeInteger(sequence)||sequence<1)throw new Error("AUDIT_SEQUENCE_INVALID");
 if(sequence===1&&previousHash!=="GENESIS")throw new Error("AUDIT_GENESIS_INVALID");
 if(sequence>1&&!/^[a-f0-9]{64}$/.test(previousHash))throw new Error("AUDIT_PREVIOUS_HASH_INVALID");
 const hash=sha256({sequence,previousHash,event:normalized});
 return {sequence,previousHash,event:normalized,hash};
}
export function verifyDurableAuditChain(rows,head=null){
 let previous="GENESIS",expected=1;
 for(const row of rows){
  if(row.sequence!==expected)return {valid:false,reason:"SEQUENCE_GAP",failedSequence:row.sequence,expectedSequence:expected};
  if(row.previousHash!==previous)return {valid:false,reason:"PREVIOUS_HASH_MISMATCH",failedSequence:row.sequence};
  if(row.hash!==sha256({sequence:row.sequence,previousHash:row.previousHash,event:row.event}))return {valid:false,reason:"EVENT_HASH_MISMATCH",failedSequence:row.sequence};
  previous=row.hash;expected++;
 }
 if(head&&(head.nextSequence!==expected||head.lastHash!==previous))return {valid:false,reason:"HEAD_MISMATCH",expectedNextSequence:expected};
 return {valid:true,count:rows.length,headHash:previous,nextSequence:expected};
}
export function assertDurableAuditStore(store){
 const methods=["transaction"];
 if(typeof store?.transaction!=="function")throw new Error("AUDIT_STORE_TRANSACTION_REQUIRED");
 return Object.freeze({
  append:async event=>{
   const normalized=normalizeAuditEvent(event);
   return store.transaction(async tx=>{
    for(const m of ["lockAuditHead","insertAuditEvent","updateAuditHead","enqueueAuditDelivery"])if(typeof tx?.[m]!=="function")throw new Error("AUDIT_TX_METHOD_REQUIRED:"+m);
    const head=await tx.lockAuditHead(normalized.tenantId);
    const existing=await tx.findAuditEventByIdempotency?.(normalized.tenantId,normalized.requestId??normalized.eventId);
    if(existing)return {event:existing,replayed:true};
    const envelope=buildAuditEnvelope(normalized,head);
    const inserted=await tx.insertAuditEvent({tenantId:normalized.tenantId,...envelope});
    await tx.updateAuditHead(normalized.tenantId,{nextSequence:envelope.sequence+1,lastHash:envelope.hash});
    await tx.enqueueAuditDelivery({tenantId:normalized.tenantId,eventId:normalized.eventId,sequence:envelope.sequence});
    return {event:inserted,replayed:false};
   });
  }
 });
}
export function classifyUploadRecovery(intent,providerMetadata,now=Date.now()){
 if(!intent||!intent.id)return {action:"INVALID_INTENT",safeToRetry:false};
 if(intent.evidenceCommitted===true)return {action:"KEEP_COMMITTED",safeToRetry:false};
 if(intent.status==="FAILED"&&intent.retryable===false)return {action:"MANUAL_REVIEW",safeToRetry:false};
 if(!providerMetadata)return {action:intent.status==="UPLOAD_STARTED"?"RETRY_CONDITIONAL_PUT":"RETRY_UPLOAD",safeToRetry:true};
 const exact=providerMetadata.sha256===intent.expectedSha256&&providerMetadata.bytes===intent.expectedBytes;
 if(!exact)return {action:"QUARANTINE_METADATA_MISMATCH",safeToRetry:false};
 if(intent.evidenceCommitted!==true)return {action:"ORPHANED_OBJECT_REVIEW",safeToRetry:false,requiresRetentionAndLegalHoldCheck:true};
 return {action:"KEEP_COMMITTED",safeToRetry:false};
}
export function transitionUploadIntent(intent,to,context={}){
 const allowed={CREATED:["UPLOAD_STARTED","FAILED"],UPLOAD_STARTED:["UPLOADED","FAILED","RECONCILE_REQUIRED"],UPLOADED:["COMMITTED","RECONCILE_REQUIRED"],RECONCILE_REQUIRED:["UPLOADED","ORPHANED","FAILED"],ORPHANED:["TOMBSTONE_PENDING","COMMITTED"],TOMBSTONE_PENDING:["TOMBSTONED","RETAINED"],COMMITTED:[],FAILED:["UPLOAD_STARTED"],TOMBSTONED:[],RETAINED:[]};
 if(!intent||!allowed[intent.status]?.includes(to))throw new Error("UPLOAD_INTENT_TRANSITION_DENIED");
 if(["ORPHANED","TOMBSTONE_PENDING","TOMBSTONED"].includes(to)&&!context.reconciliationId)throw new Error("RECONCILIATION_ID_REQUIRED");
 if(to==="TOMBSTONE_PENDING"&&context.evidenceCommitted===true)throw new Error("COMMITTED_EVIDENCE_CANNOT_BE_TOMBSTONED");
 if(to==="TOMBSTONED"&&(context.legalHold===true||context.retentionActive===true))throw new Error("RETENTION_OR_LEGAL_HOLD_BLOCKS_TOMBSTONE");
 return {...intent,status:to,version:(intent.version??0)+1,updatedAt:context.at??new Date().toISOString(),lastReason:context.reason??null};
}
export function classifyAuditOutbox(row,now=Date.now()){
 if(row.status==="delivered")return {action:"NONE",terminal:true};
 if(row.status==="processing"&&Date.parse(row.leaseExpiresAt||0)<=now)return {action:"RECOVER_EXPIRED_LEASE",terminal:false};
 if(row.status==="pending"||row.status==="failed"){
  if(row.attempts>=row.maxAttempts)return {action:"DEAD_LETTER",terminal:true};
  if(Date.parse(row.availableAt||0)<=now)return {action:"CLAIM",terminal:false};
  return {action:"WAIT",terminal:false};
 }
 if(row.status==="processing")return {action:"WAIT_FOR_LEASE",terminal:false};
 return {action:"MANUAL_REVIEW",terminal:true};
}

export function transitionAuditOutbox(row,action,context={}){
 const now=context.now??Date.now(),at=new Date(now).toISOString();
 if(action==="CLAIM"||action==="RECOVER_EXPIRED_LEASE"){
  if(!["pending","failed","processing"].includes(row.status))throw new Error("OUTBOX_CLAIM_STATE_DENIED");
  if(row.status==="processing"&&Date.parse(row.leaseExpiresAt||0)>now)throw new Error("OUTBOX_LEASE_STILL_ACTIVE");
  if((row.attempts??0)>=(row.maxAttempts??12))throw new Error("OUTBOX_ATTEMPTS_EXHAUSTED");
  if(!context.workerId||!context.leaseMs||context.leaseMs<1000)throw new Error("OUTBOX_LEASE_CONTEXT_REQUIRED");
  return {...row,status:"processing",attempts:(row.attempts??0)+1,leaseOwner:context.workerId,leaseExpiresAt:new Date(now+context.leaseMs).toISOString(),updatedAt:at};
 }
 if(action==="DELIVERED"){
  if(row.status!=="processing"||row.leaseOwner!==context.workerId)throw new Error("OUTBOX_LEASE_OWNER_MISMATCH");
  return {...row,status:"delivered",leaseOwner:null,leaseExpiresAt:null,deliveredAt:at,updatedAt:at,lastErrorCode:null};
 }
 if(action==="FAILED"){
  if(row.status!=="processing"||row.leaseOwner!==context.workerId)throw new Error("OUTBOX_LEASE_OWNER_MISMATCH");
  const exhausted=(row.attempts??0)>=(row.maxAttempts??12);
  const delay=Math.min(context.maxDelayMs??3600000,(context.baseDelayMs??1000)*2**Math.max(0,(row.attempts??1)-1));
  return {...row,status:exhausted?"dead_letter":"failed",leaseOwner:null,leaseExpiresAt:null,availableAt:new Date(now+delay).toISOString(),lastErrorCode:context.errorCode??"DELIVERY_FAILED",updatedAt:at};
 }
 throw new Error("OUTBOX_ACTION_UNKNOWN");
}

export function buildP205OperationalReport({auditRows=[],auditHead=null,outboxRows=[],uploadIntents=[],providerMetadata=[]}={}){
 const chain=verifyDurableAuditChain(auditRows,auditHead);
 const outbox=outboxRows.map(row=>({id:row.id,...classifyAuditOutbox(row)}));
 const uploads=uploadIntents.map(intent=>({id:intent.id,...classifyUploadRecovery(intent,providerMetadata.find(m=>m.objectKey===intent.objectKey&&m.versionId===intent.versionId))}));
 return {schemaVersion:1,phase:"P205",audit:{chainValid:chain.valid,count:chain.count??auditRows.length,reason:chain.reason??null},outbox:{total:outbox.length,actions:outbox},uploads:{total:uploads.length,actions:uploads},readiness:chain.valid&&outbox.every(x=>x.action!=="DEAD_LETTER"&&x.action!=="MANUAL_REVIEW")&&uploads.every(x=>!["QUARANTINE_METADATA_MISMATCH","MANUAL_REVIEW"].includes(x.action))?"READY":"BLOCKED"};
}
