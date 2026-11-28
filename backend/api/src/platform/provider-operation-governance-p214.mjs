import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { createAuditIntegrityP212Repository } from "./audit-integrity-p212-repository.mjs";
import { createProviderCircuitBreakerP217Repository } from "./provider-circuit-breaker-p217-repository.mjs";
const repository=createAuditIntegrityP212Repository({db:sequelize,queryTypes:{SELECT:QueryTypes.SELECT}});
const circuit=createProviderCircuitBreakerP217Repository({db:sequelize,queryTypes:{SELECT:QueryTypes.SELECT}});
export function createProviderOperationExecutor({tenantId,providerCode,actorId,endpoint}={}){
 if(!tenantId||!providerCode||!actorId||typeof endpoint!=="string")throw new Error("P214_PROVIDER_OPERATION_CONTEXT_REQUIRED");
 let endpointOrigin;try{endpointOrigin=new URL(endpoint).origin}catch{throw new Error("P214_PROVIDER_ENDPOINT_INVALID")}
 return (action,operation)=>repository.executeProviderOperation({tenantId,providerCode,actorId,action,endpointOrigin},async operationContext=>{
  const permit=await circuit.acquire(operationContext);
  if(!permit.allowed)throw Object.assign(new Error(permit.code),{code:permit.code});
  try{
   const result=await operation(operationContext);
   if(result?.outcome==="unknown"||result?.status==="unknown"||Number(result?.statusCode)>=500){
    await circuit.recordFailure(operationContext,Object.assign(new Error("PROVIDER_TRANSIENT_PROVIDER_RESPONSE"),{code:"PROVIDER_TRANSIENT_PROVIDER_RESPONSE"}));
   }else await circuit.recordSuccess(operationContext);
   return result;
  }catch(error){if(!String(error?.code??error?.message??"").startsWith("PROVIDER_CIRCUIT_"))await circuit.recordFailure(operationContext,error);throw error;}
 });
}
