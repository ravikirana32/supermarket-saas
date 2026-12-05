import { readBoundedStorageJsonObject } from "./refund-dispute-evidence-storage-contract.js";
import {
  classifyEvidenceSubmissionHttpStatus, isValidProviderSubmissionId, normalizeEvidenceSubmissionStatus,
  type EvidenceSubmissionAdapter, type EvidenceSubmissionStatus
} from "./refund-dispute-evidence-submission-contract.js";
export type EvidenceSubmissionProviderResult={outcome:EvidenceSubmissionStatus;providerSubmissionId:string|null;statusCode:number;reason:string|null};
export type ProviderOperationExecutor=<T>(action:"provider.read"|"provider.write",operation:(context:{operationId:string})=>Promise<T>)=>Promise<T>;
function requireExecutor(execute:ProviderOperationExecutor|undefined):ProviderOperationExecutor{if(typeof execute!=="function")throw new Error("P212_PROVIDER_OPERATION_GATE_REQUIRED");return execute;}
export function sanitizeEvidenceProviderDiagnostic(value:unknown):string|null{if(typeof value!=="string")return null;const reason=value.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g," ").replace(/\bBearer\s+[A-Za-z0-9._~+\/-]+=*/gi,"Bearer [REDACTED]").replace(/\b(api[_-]?key|access[_-]?token|refresh[_-]?token|token|secret|password|authorization)\s*[:=]\s*[^\s,;]+/gi,"$1=[REDACTED]").replace(/https?:\/\/[^\s,;]+/gi,"[URL REDACTED]").replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,"[EMAIL REDACTED]").replace(/\s+/g," ").trim().slice(0,240);return reason||null;}
function assertProviderDisputeIdentity(body:Record<string,unknown>,expected:string){if(body.disputeId!==undefined&&body.disputeId!==expected)throw Object.assign(new Error("PROVIDER_EVIDENCE_DISPUTE_IDENTITY_MISMATCH"),{statusCode:409});}
export function buildEvidenceSubmissionEndpoint(baseUrl:string,providerDisputeId:string,providerSubmissionId?:string){
 const base=baseUrl.endsWith("/")?baseUrl:`${baseUrl}/`;
 const suffix=providerSubmissionId===undefined?"":`/${encodeURIComponent(providerSubmissionId)}`;
 return new URL(`disputes/${encodeURIComponent(providerDisputeId)}/evidence-submissions${suffix}`,base);
}
export async function submitEvidenceToProvider(adapter:EvidenceSubmissionAdapter,input:{providerDisputeId:string;evidence:Array<{fileName:string;contentType:string;sizeBytes:number;sha256:string;note:string;downloadUrl:string}>;note:string;idempotencyKey:string},execute?:ProviderOperationExecutor):Promise<EvidenceSubmissionProviderResult>{
 const gate=requireExecutor(execute),endpoint=buildEvidenceSubmissionEndpoint(adapter.baseUrl,input.providerDisputeId);
 const response=await gate("provider.write",context=>fetch(endpoint,{method:"POST",redirect:"error",signal:AbortSignal.timeout(20000),headers:{"content-type":"application/json",authorization:`Bearer ${adapter.apiToken}`,"idempotency-key":input.idempotencyKey,"x-provider-operation-id":context.operationId},body:JSON.stringify({disputeId:input.providerDisputeId,evidence:input.evidence,note:input.note})}));
 if(!response.ok){const ambiguous=classifyEvidenceSubmissionHttpStatus(response.status)==="ambiguous";let providerSubmissionId:string|null=null;if(ambiguous){try{const body=await readBoundedStorageJsonObject(response,16*1024);if(isValidProviderSubmissionId(body.submissionId))providerSubmissionId=body.submissionId;}catch{}}else await response.body?.cancel().catch(()=>undefined);return{outcome:ambiguous?"unknown":"rejected",providerSubmissionId,statusCode:response.status,reason:`provider_http_${response.status}`};}
 let body:Record<string,unknown>;try{body=await readBoundedStorageJsonObject(response,16*1024);}catch{return{outcome:"unknown",providerSubmissionId:null,statusCode:response.status,reason:"provider_submission_response_invalid"};}
 assertProviderDisputeIdentity(body,input.providerDisputeId);\n const outcome=normalizeEvidenceSubmissionStatus(body.status,adapter),providerSubmissionId=isValidProviderSubmissionId(body.submissionId)?body.submissionId:null;
 if(!providerSubmissionId||outcome==="unknown"||outcome==="not_found")return{outcome:"unknown",providerSubmissionId,statusCode:response.status,reason:"provider_submission_outcome_unknown"};
 const reason=sanitizeEvidenceProviderDiagnostic(body.reason);
 return{outcome,providerSubmissionId,statusCode:response.status,reason};
}
export async function lookupEvidenceSubmissionAtProvider(adapter:EvidenceSubmissionAdapter,input:{providerDisputeId:string;providerSubmissionId:string},execute?:ProviderOperationExecutor):Promise<{outcome:EvidenceSubmissionStatus;providerSubmissionId:string;reason:string|null;statusCode:number}>{
 const gate=requireExecutor(execute),endpoint=buildEvidenceSubmissionEndpoint(adapter.baseUrl,input.providerDisputeId,input.providerSubmissionId);
 const response=await gate("provider.read",context=>fetch(endpoint,{method:"GET",redirect:"error",signal:AbortSignal.timeout(15000),headers:{authorization:`Bearer ${adapter.apiToken}`,accept:"application/json","x-provider-operation-id":context.operationId}}));
 if(!response.ok){await response.body?.cancel().catch(()=>undefined);const code=response.status===404?"PROVIDER_EVIDENCE_STATUS_NOT_FOUND":classifyEvidenceSubmissionHttpStatus(response.status)==="ambiguous"?"PROVIDER_EVIDENCE_STATUS_TEMPORARILY_UNAVAILABLE":"PROVIDER_EVIDENCE_STATUS_REJECTED";throw Object.assign(new Error(code),{statusCode:502});}
 let body:Record<string,unknown>;try{body=await readBoundedStorageJsonObject(response,8192);}catch{throw Object.assign(new Error("PROVIDER_EVIDENCE_STATUS_RESPONSE_INVALID"),{statusCode:502});}
 assertProviderDisputeIdentity(body,input.providerDisputeId);\n const outcome=normalizeEvidenceSubmissionStatus(body.status,adapter);if(outcome==="unknown")throw Object.assign(new Error("PROVIDER_EVIDENCE_STATUS_RESPONSE_INVALID"),{statusCode:502});
 if(body.submissionId!==input.providerSubmissionId)throw Object.assign(new Error("PROVIDER_EVIDENCE_STATUS_IDENTITY_MISMATCH"),{statusCode:409});
 const reason=sanitizeEvidenceProviderDiagnostic(body.reason);
 return{outcome,providerSubmissionId:input.providerSubmissionId,reason,statusCode:response.status};
}
