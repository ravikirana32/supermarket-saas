import { createHmac } from "node:crypto";
import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
function fail(code:string,statusCode=409):never{throw Object.assign(new Error(code),{statusCode});}
type Config={adapterUrl:string;providerCode:string;secret:string;returnUrl:string;callbackUrl:string;allowedCheckoutOrigins:string[]};

export async function createSubscriptionPaymentSession(tenantId:string,attemptId:string,cfg:Config){
 const claim=await sequelize.transaction(async tx=>{
  const rows=await sequelize.query<any>(`SELECT a.*,i.tenant_id,i.invoice_number,i.status invoice_status,t.name tenant_name
   FROM platform.subscription_payment_attempts a JOIN platform.subscription_invoices i ON i.id=a.invoice_id
   JOIN tenant.tenants t ON t.id=i.tenant_id WHERE a.id=:attemptId AND i.tenant_id=:tenantId
   FOR UPDATE OF a,i`,{replacements:{attemptId,tenantId},type:QueryTypes.SELECT,transaction:tx});
  const a=rows[0];if(!a)fail("SUBSCRIPTION_PAYMENT_ATTEMPT_NOT_FOUND",404);
  if(a.provider_code!==cfg.providerCode)fail("SUBSCRIPTION_PAYMENT_PROVIDER_MISMATCH");
  if(a.status!=="pending"||a.invoice_status!=="open")fail("SUBSCRIPTION_PAYMENT_NOT_PENDING");
  if(a.provider_session_id&&a.checkout_url&&a.session_expires_at&&new Date(a.session_expires_at).getTime()>Date.now()+15000)
   return {a,replayed:true,n:Number(a.session_attempt||1)};
  if(a.session_request_started_at){
   if(Date.now()-new Date(a.session_request_started_at).getTime()<30000)fail("SUBSCRIPTION_PAYMENT_SESSION_IN_PROGRESS");
   await sequelize.query(`UPDATE platform.subscription_payment_session_attempts SET status='failed',error_code='SESSION_LEASE_EXPIRED',completed_at=now()
    WHERE payment_attempt_id=:id AND attempt_number=:n AND status='requesting'`,{replacements:{id:attemptId,n:Number(a.session_attempt||0)},transaction:tx});
  }
  if(a.session_retry_after&&new Date(a.session_retry_after).getTime()>Date.now())fail("SUBSCRIPTION_PAYMENT_SESSION_RETRY_COOLDOWN",429);
  if(a.provider_session_id)await sequelize.query(`UPDATE platform.subscription_payment_session_attempts SET status='expired',updated_at=now()
   WHERE payment_attempt_id=:id AND attempt_number=:n AND status='ready'`,{replacements:{id:attemptId,n:Number(a.session_attempt||1)},transaction:tx});
  const n=Number(a.session_attempt||0)+1,key=`saas-subscription-payment-session:${attemptId}:${n}`;
  await sequelize.query(`UPDATE platform.subscription_payment_attempts SET session_attempt=:n,provider_session_id=NULL,checkout_url=NULL,
   session_expires_at=NULL,session_request_started_at=now(),session_retry_after=NULL,session_last_error_code=NULL WHERE id=:id`,
   {replacements:{id:attemptId,n},transaction:tx});
  await sequelize.query(`INSERT INTO platform.subscription_payment_session_attempts(payment_attempt_id,tenant_id,attempt_number,status,idempotency_key)
   VALUES(:id,:tenantId,:n,'requesting',:key)`,{replacements:{id:attemptId,tenantId,n,key},transaction:tx});
  return {a,replayed:false,n};
 });
 if(claim.replayed){const a=claim.a;return {attemptId,providerCode:a.provider_code,providerSessionId:a.provider_session_id,checkoutUrl:a.checkout_url,expiresAt:a.session_expires_at,attempt:claim.n,replayed:true};}
 const a=claim.a,n=claim.n,key=`saas-subscription-payment-session:${attemptId}:${n}`;
 const failAttempt=async(code:string):Promise<never>=>{
  await sequelize.transaction(async tx=>{
   await sequelize.query(`UPDATE platform.subscription_payment_attempts SET session_request_started_at=NULL,session_retry_after=now()+interval '15 seconds',session_last_error_code=:code WHERE id=:id AND session_attempt=:n AND status='pending'`,{replacements:{id:attemptId,n,code},transaction:tx});
   await sequelize.query(`UPDATE platform.subscription_payment_session_attempts SET status='failed',error_code=:code,completed_at=now(),updated_at=now() WHERE payment_attempt_id=:id AND attempt_number=:n AND status='requesting'`,{replacements:{id:attemptId,n,code},transaction:tx});
  });throw fail(code,502);
 };
 const returnUrl=new URL(cfg.returnUrl);returnUrl.searchParams.set("payment_attempt_id",attemptId);
 const payload={tenantId,paymentAttemptId:attemptId,invoiceId:a.invoice_id,invoiceNumber:a.invoice_number,providerCode:a.provider_code,
  amountMinor:String(a.amount_minor),currencyCode:String(a.currency_code).trim(),tenant:{name:a.tenant_name},returnUrl:returnUrl.toString(),callbackUrl:cfg.callbackUrl};
 const raw=JSON.stringify(payload),signature=createHmac("sha256",cfg.secret).update(raw).digest("hex");
 let response:Response;try{response=await fetch(cfg.adapterUrl,{method:"POST",headers:{"content-type":"application/json","x-payment-signature":signature,"idempotency-key":key},body:raw,signal:AbortSignal.timeout(10000)});}
 catch{return failAttempt("SUBSCRIPTION_PAYMENT_ADAPTER_UNAVAILABLE");}
 if(!response.ok)return failAttempt("SUBSCRIPTION_PAYMENT_ADAPTER_REJECTED");
 let result:any;try{result=await response.json();}catch{return failAttempt("SUBSCRIPTION_PAYMENT_ADAPTER_INVALID_RESPONSE");}
 const sessionId=typeof result?.sessionId==="string"?result.sessionId.trim():"",checkoutUrl=typeof result?.checkoutUrl==="string"?result.checkoutUrl.trim():"",expiresAt=typeof result?.expiresAt==="string"?result.expiresAt:"";
 let url:URL,expiry:number;try{url=new URL(checkoutUrl);expiry=Date.parse(expiresAt);}catch{return failAttempt("SUBSCRIPTION_PAYMENT_ADAPTER_INVALID_RESPONSE");}
 if(!sessionId||sessionId.length>200||url.protocol!=="https:"||url.username||url.password||!cfg.allowedCheckoutOrigins.includes(url.origin)||
  !Number.isFinite(expiry)||expiry<=Date.now()+15000||expiry>Date.now()+3600000)return failAttempt("SUBSCRIPTION_PAYMENT_ADAPTER_INVALID_RESPONSE");
 return sequelize.transaction(async tx=>{
  const locked=await sequelize.query<any>(`SELECT a.status,i.status invoice_status,a.session_attempt FROM platform.subscription_payment_attempts a
   JOIN platform.subscription_invoices i ON i.id=a.invoice_id WHERE a.id=:id AND i.tenant_id=:tenantId FOR UPDATE OF a,i`,
   {replacements:{id:attemptId,tenantId},type:QueryTypes.SELECT,transaction:tx});
  if(!locked.length)fail("SUBSCRIPTION_PAYMENT_ATTEMPT_NOT_FOUND",404);
  if(locked[0].status!=="pending"||locked[0].invoice_status!=="open")fail("SUBSCRIPTION_PAYMENT_NOT_PENDING");
  if(Number(locked[0].session_attempt)!==n)fail("SUBSCRIPTION_PAYMENT_SESSION_SUPERSEDED");
  await sequelize.query(`UPDATE platform.subscription_payment_attempts SET provider_session_id=:sessionId,checkout_url=:url,
   session_expires_at=:expiresAt,session_created_at=now(),session_request_started_at=NULL,session_retry_after=NULL,session_last_error_code=NULL
   WHERE id=:id AND session_attempt=:n AND status='pending'`,{replacements:{id:attemptId,n,sessionId,url:checkoutUrl,expiresAt},transaction:tx});
  await sequelize.query(`UPDATE platform.subscription_payment_session_attempts SET status='ready',provider_session_id=:sessionId,checkout_url=:url,
   expires_at=:expiresAt,completed_at=now(),updated_at=now() WHERE payment_attempt_id=:id AND attempt_number=:n AND status='requesting'`,
   {replacements:{id:attemptId,n,sessionId,url:checkoutUrl,expiresAt},transaction:tx});
  return {attemptId,providerCode:a.provider_code,providerSessionId:sessionId,checkoutUrl,expiresAt,attempt:n,replayed:false};
 });
}
export async function getSubscriptionPaymentSessionStatus(tenantId:string,attemptId:string){
 const rows=await sequelize.query<any>(`SELECT a.id AS "attemptId",a.provider_code AS "providerCode",a.status,
  a.amount_minor::text AS "amountMinor",a.currency_code AS "currencyCode",a.provider_reference AS "providerReference",
  a.provider_session_id AS "providerSessionId",a.session_expires_at AS "sessionExpiresAt",a.session_attempt AS "sessionAttempt",
  a.session_retry_after AS "sessionRetryAfter",a.session_last_error_code AS "sessionLastErrorCode",
  i.id AS "invoiceId",i.invoice_number AS "invoiceNumber",i.status AS "invoiceStatus"
  FROM platform.subscription_payment_attempts a JOIN platform.subscription_invoices i ON i.id=a.invoice_id
  WHERE a.id=:id AND i.tenant_id=:tenantId LIMIT 1`,{replacements:{id:attemptId,tenantId},type:QueryTypes.SELECT});
 if(!rows.length)fail("SUBSCRIPTION_PAYMENT_ATTEMPT_NOT_FOUND",404);return rows[0];
}
