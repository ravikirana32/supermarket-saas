import {createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode});};
type Amounts={igstMinor:string;cgstMinor:string;sgstMinor:string;cessMinor:string;interestMinor:string;lateFeeMinor:string};
type Input={returnPeriod:string;asOfDate:string;balanceType:"electronic_cash_ledger"|"opening_tax_liability";currencyCode:string;sourceReference:string;evidenceReference:string;note:string;idempotencyKey:string}&Amounts;
export async function createGstReturnOpeningBalanceEvidence(tenantId:string,userId:string,input:Input){
 const key=input.idempotencyKey.trim(),source=input.sourceReference.trim(),evidence=input.evidenceReference.trim(),note=input.note.trim(),currency=input.currencyCode.trim().toUpperCase();
 if(!/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(input.returnPeriod)||input.asOfDate.slice(0,7)!==input.returnPeriod||! /^[A-Z]{3}$/.test(currency)||
  key.length<8||key.length>160||source.length<3||source.length>180||evidence.length<4||evidence.length>240||note.length<5||note.length>500||
  [input.igstMinor,input.cgstMinor,input.sgstMinor,input.cessMinor,input.interestMinor,input.lateFeeMinor].some(v=>!/^[0-9]{1,14}$/.test(v)))
  throw fail("GST_RETURN_OPENING_BALANCE_INPUT_INVALID",400);
 if(input.balanceType==="electronic_cash_ledger"&&(BigInt(input.interestMinor)!==0n||BigInt(input.lateFeeMinor)!==0n))throw fail("GST_RETURN_CASH_LEDGER_INTEREST_FIELDS_NOT_ALLOWED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const settings=await sequelize.query<any>("SELECT functional_currency_code FROM finance.tenant_settings WHERE tenant_id=:tenantId",{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  if(!settings.length)throw fail("FINANCE_NOT_INITIALIZED",409);
  if(String(settings[0].functional_currency_code).trim()!==currency)throw fail("GST_RETURN_OPENING_BALANCE_CURRENCY_MISMATCH",409);
  const fingerprint=createHash("sha256").update(JSON.stringify({returnPeriod:input.returnPeriod,asOfDate:input.asOfDate,balanceType:input.balanceType,currencyCode:currency,amounts:[input.igstMinor,input.cgstMinor,input.sgstMinor,input.cessMinor,input.interestMinor,input.lateFeeMinor],source,evidence,note})).digest("hex");
  const existing=await sequelize.query<any>("SELECT id,request_fingerprint AS \"requestFingerprint\",status FROM finance.gst_return_opening_balance_evidence WHERE tenant_id=:tenantId AND idempotency_key=:key FOR UPDATE",{replacements:{tenantId,key},type:QueryTypes.SELECT,transaction:tx});
  if(existing.length){if(existing[0].requestFingerprint!==fingerprint)throw fail("GST_RETURN_OPENING_BALANCE_IDEMPOTENCY_CONFLICT",409);return {...existing[0],replayed:true};}
  const rows=await sequelize.query<any>(`INSERT INTO finance.gst_return_opening_balance_evidence(tenant_id,return_period,as_of_date,balance_type,igst_minor,cgst_minor,sgst_minor,cess_minor,interest_minor,late_fee_minor,currency_code,source_reference,evidence_reference,note,idempotency_key,request_fingerprint,requested_by)
   VALUES(:tenantId,:period,:asOf,:type,:igst,:cgst,:sgst,:cess,:interest,:lateFee,:currency,:source,:evidence,:note,:key,:fingerprint,:userId)
   RETURNING id,return_period AS "returnPeriod",as_of_date AS "asOfDate",balance_type AS "balanceType",igst_minor::text AS "igstMinor",cgst_minor::text AS "cgstMinor",sgst_minor::text AS "sgstMinor",cess_minor::text AS "cessMinor",interest_minor::text AS "interestMinor",late_fee_minor::text AS "lateFeeMinor",currency_code AS "currencyCode",source_reference AS "sourceReference",evidence_reference AS "evidenceReference",status,created_at AS "createdAt"`,
   {replacements:{tenantId,period:input.returnPeriod,asOf:input.asOfDate,type:input.balanceType,igst:input.igstMinor,cgst:input.cgstMinor,sgst:input.sgstMinor,cess:input.cessMinor,interest:input.interestMinor,lateFee:input.lateFeeMinor,currency,source,evidence,note,key,fingerprint,userId},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query("INSERT INTO finance.gst_return_opening_balance_events(tenant_id,evidence_id,actor_user_id,event_type,metadata) VALUES(:tenantId,:id,:userId,'created',CAST(:metadata AS jsonb))",
   {replacements:{tenantId,id:rows[0].id,userId,metadata:JSON.stringify({returnPeriod:input.returnPeriod,balanceType:input.balanceType,currencyCode:currency,sourceReference:source,evidenceReference:evidence})},transaction:tx});
  return {...rows[0],replayed:false};
 });
}
export async function listGstReturnOpeningBalanceEvidence(tenantId:string,input:{returnPeriod?:string;status?:"pending_review"|"approved"|"rejected"}={}){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id,return_period AS "returnPeriod",as_of_date AS "asOfDate",balance_type AS "balanceType",igst_minor::text AS "igstMinor",cgst_minor::text AS "cgstMinor",sgst_minor::text AS "sgstMinor",cess_minor::text AS "cessMinor",interest_minor::text AS "interestMinor",late_fee_minor::text AS "lateFeeMinor",currency_code AS "currencyCode",source_reference AS "sourceReference",evidence_reference AS "evidenceReference",note,status,requested_by AS "requestedBy",reviewed_by AS "reviewedBy",reviewed_at AS "reviewedAt",review_note AS "reviewNote",created_at AS "createdAt"
 FROM finance.gst_return_opening_balance_evidence WHERE tenant_id=:tenantId AND (:period IS NULL OR return_period=:period) AND (:status IS NULL OR status=:status) ORDER BY return_period DESC,balance_type,created_at DESC LIMIT 100`,
 {replacements:{tenantId,period:input.returnPeriod??null,status:input.status??null},type:QueryTypes.SELECT,transaction:tx}));
}
export async function reviewGstReturnOpeningBalanceEvidence(tenantId:string,userId:string,id:string,input:{decision:"approved"|"rejected";note:string}){
 if(input.note.trim().length<5)throw fail("GST_RETURN_OPENING_BALANCE_REVIEW_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>("SELECT id,requested_by AS \"requestedBy\",status,return_period AS \"returnPeriod\",balance_type AS \"balanceType\" FROM finance.gst_return_opening_balance_evidence WHERE tenant_id=:tenantId AND id=:id FOR UPDATE",{replacements:{tenantId,id},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("GST_RETURN_OPENING_BALANCE_NOT_FOUND",404);
  if(rows[0].requestedBy===userId)throw fail("GST_RETURN_OPENING_BALANCE_MAKER_CANNOT_REVIEW",403);
  if(rows[0].status!=="pending_review")throw fail("GST_RETURN_OPENING_BALANCE_NOT_PENDING",409);
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:lockKey,0))",{replacements:{lockKey:tenantId+":"+rows[0].returnPeriod+":"+rows[0].balanceType},type:QueryTypes.SELECT,transaction:tx});
  if(input.decision==="approved"){
   const existing=await sequelize.query<any>("SELECT id FROM finance.gst_return_opening_balance_evidence WHERE tenant_id=:tenantId AND return_period=:period AND balance_type=:type AND status='approved' AND id<>:id FOR UPDATE",{replacements:{tenantId,period:rows[0].returnPeriod,type:rows[0].balanceType,id},type:QueryTypes.SELECT,transaction:tx});
   if(existing.length)throw fail("GST_RETURN_OPENING_BALANCE_ALREADY_APPROVED",409);
  }
  await sequelize.query("UPDATE finance.gst_return_opening_balance_evidence SET status=:decision,reviewed_by=:userId,reviewed_at=now(),review_note=:note,updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
   {replacements:{tenantId,id,userId,decision:input.decision,note:input.note.trim()},transaction:tx});
  await sequelize.query("INSERT INTO finance.gst_return_opening_balance_events(tenant_id,evidence_id,actor_user_id,event_type,metadata) VALUES(:tenantId,:id,:userId,:event,CAST(:metadata AS jsonb))",
   {replacements:{tenantId,id,userId,event:input.decision,metadata:JSON.stringify({note:input.note.trim(),returnPeriod:rows[0].returnPeriod,balanceType:rows[0].balanceType})},transaction:tx});
  return {evidenceId:id,status:input.decision};
 });
}
