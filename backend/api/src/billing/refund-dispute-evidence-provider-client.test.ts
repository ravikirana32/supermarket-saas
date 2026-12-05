import { afterEach, describe, expect, it, vi } from "vitest";
import { buildEvidenceSubmissionEndpoint, lookupEvidenceSubmissionAtProvider, submitEvidenceToProvider } from "./refund-dispute-evidence-provider-client.js";
import { isValidProviderSubmissionId } from "./refund-dispute-evidence-submission-contract.js";
const adapter={baseUrl:"https://provider.example",apiToken:"provider-token-12345678901234567890",acceptedStatuses:["received"],rejectedStatuses:["declined"],pendingStatuses:["queued"],notFoundStatuses:["absent"]};
const input={providerDisputeId:"dispute-1",evidence:[{fileName:"receipt.pdf",contentType:"application/pdf",sizeBytes:10,sha256:"a".repeat(64),note:"receipt",downloadUrl:"https://storage.example/evidence"}],note:"supporting evidence",idempotencyKey:"idempotency-key-123"};
const pass=async <T>(_action:"provider.read"|"provider.write",operation:(context:{operationId:string})=>Promise<T>):Promise<T>=>operation({operationId:"test-operation-uuid"});
afterEach(()=>vi.unstubAllGlobals());
describe("P212 governed refund-dispute evidence provider client",()=>{
 it("requires an operation gate before any write",async()=>{const f=vi.fn();vi.stubGlobal("fetch",f);await expect(submitEvidenceToProvider(adapter,input)).rejects.toThrow("P212_PROVIDER_OPERATION_GATE_REQUIRED");expect(f).not.toHaveBeenCalled();});
 it("requires an operation gate before any status read",async()=>{const f=vi.fn();vi.stubGlobal("fetch",f);await expect(lookupEvidenceSubmissionAtProvider(adapter,{providerDisputeId:"dispute-1",providerSubmissionId:"provider-sub-1"})).rejects.toThrow("P212_PROVIDER_OPERATION_GATE_REQUIRED");expect(f).not.toHaveBeenCalled();});
 it("executes submit inside the write gate",async()=>{const fetchMock=vi.fn(async(_input:any,init?:RequestInit)=>{expect(new Headers(init?.headers).get("x-provider-operation-id")).toBe("test-operation-uuid");return new Response(JSON.stringify({status:"received",submissionId:"provider-sub-1"}),{status:200,headers:{"content-type":"application/json"}})});vi.stubGlobal("fetch",fetchMock);const calls:string[]=[];const gate=async <T>(action:"provider.read"|"provider.write",operation:(context:{operationId:string})=>Promise<T>):Promise<T>=>{calls.push(action);return operation({operationId:"test-operation-uuid"});};await expect(submitEvidenceToProvider(adapter,input,gate)).resolves.toMatchObject({outcome:"accepted",providerSubmissionId:"provider-sub-1"});expect(calls).toEqual(["provider.write"]);expect(fetchMock).toHaveBeenCalledTimes(1);});
 it("executes status reconciliation inside the read gate",async()=>{const fetchMock=vi.fn(async()=>new Response(JSON.stringify({status:"received",submissionId:"provider-sub-1"}),{status:200,headers:{"content-type":"application/json"}}));vi.stubGlobal("fetch",fetchMock);const calls:string[]=[];const gate=async <T>(action:"provider.read"|"provider.write",operation:()=>Promise<T>):Promise<T>=>{calls.push(action);return operation();};await expect(lookupEvidenceSubmissionAtProvider(adapter,{providerDisputeId:"dispute-1",providerSubmissionId:"provider-sub-1"},gate)).resolves.toMatchObject({outcome:"accepted"});expect(calls).toEqual(["provider.read"]);});
 it("does not invoke fetch when the gate denies the operation",async()=>{const fetchMock=vi.fn();vi.stubGlobal("fetch",fetchMock);const deny=async <T>():Promise<T>=>{throw new Error("PROVIDER_EMERGENCY_DISABLED");};await expect(submitEvidenceToProvider(adapter,input,deny)).rejects.toThrow("PROVIDER_EMERGENCY_DISABLED");expect(fetchMock).not.toHaveBeenCalled();});
 it("preserves provider submission identity checks",async()=>{vi.stubGlobal("fetch",vi.fn(async()=>new Response(JSON.stringify({status:"received",submissionId:"different"}),{status:200,headers:{"content-type":"application/json"}})));await expect(lookupEvidenceSubmissionAtProvider(adapter,{providerDisputeId:"dispute-1",providerSubmissionId:"expected"},pass)).rejects.toThrow("PROVIDER_EVIDENCE_STATUS_IDENTITY_MISMATCH");});
 it("preserves provider API base paths and encodes both evidence identifiers",()=>{
  const endpoint=buildEvidenceSubmissionEndpoint("https://provider.example/v1","dispute/one","submission one");
  expect(endpoint.pathname).toBe("/v1/disputes/dispute%2Fone/evidence-submissions/submission%20one");
 });
 it("rejects provider submission identifiers containing Unicode control separators",()=>{
  expect(isValidProviderSubmissionId("provider-sub-1")).toBe(true);
  for(const value of ["provider\\u0085id","provider\\u2028id","provider\\u2029id"])expect(isValidProviderSubmissionId(value)).toBe(false);
 });
 it("sanitizes provider-supplied evidence reasons before exposing them",async()=>{
  vi.stubGlobal("fetch",vi.fn(async()=>new Response(JSON.stringify({status:"received",submissionId:"provider-sub-1",reason:"accepted\\u0085by\\u2028provider"}),{status:200,headers:{"content-type":"application/json"}})));
  await expect(submitEvidenceToProvider(adapter,input,pass)).resolves.toMatchObject({reason:"accepted by provider"});
 });

 it("redacts credentials, URLs and email addresses from provider diagnostics",async()=>{
  vi.stubGlobal("fetch",vi.fn(async()=>new Response(JSON.stringify({status:"received",submissionId:"provider-sub-1",reason:"Bearer abc.def token=supersecret https://internal.example/path?key=abc ops@example.com"}),{status:200,headers:{"content-type":"application/json"}})));
  const result=await submitEvidenceToProvider(adapter,input,pass);
  expect(result.reason).toContain("Bearer [REDACTED]");
  expect(result.reason).toContain("token=[REDACTED]");
  expect(result.reason).toContain("[URL REDACTED]");
  expect(result.reason).toContain("[EMAIL REDACTED]");
  expect(result.reason).not.toContain("supersecret");
  expect(result.reason).not.toContain("ops@example.com");
 });
 it("rejects provider status responses correlated to a different dispute",async()=>{
  vi.stubGlobal("fetch",vi.fn(async()=>new Response(JSON.stringify({status:"received",submissionId:"provider-sub-1",disputeId:"another-dispute"}),{status:200,headers:{"content-type":"application/json"}})));
  await expect(lookupEvidenceSubmissionAtProvider(adapter,{providerDisputeId:"dispute-1",providerSubmissionId:"provider-sub-1"},pass)).rejects.toThrow("PROVIDER_EVIDENCE_DISPUTE_IDENTITY_MISMATCH");
 });
 it("rejects provider submit responses correlated to a different dispute",async()=>{
  vi.stubGlobal("fetch",vi.fn(async()=>new Response(JSON.stringify({status:"received",submissionId:"provider-sub-1",disputeId:"another-dispute"}),{status:200,headers:{"content-type":"application/json"}})));
  await expect(submitEvidenceToProvider(adapter,input,pass)).rejects.toThrow("PROVIDER_EVIDENCE_DISPUTE_IDENTITY_MISMATCH");
 });
 it("rejects status responses that omit the provider submission identity",async()=>{
  vi.stubGlobal("fetch",vi.fn(async()=>new Response(JSON.stringify({status:"received"}),{status:200,headers:{"content-type":"application/json"}})));
  await expect(lookupEvidenceSubmissionAtProvider(adapter,{providerDisputeId:"dispute-1",providerSubmissionId:"expected"},pass)).rejects.toThrow("PROVIDER_EVIDENCE_STATUS_IDENTITY_MISMATCH");
 });

});
