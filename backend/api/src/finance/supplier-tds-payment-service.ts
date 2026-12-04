import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {postSupplierTdsPaymentJournalInTransaction} from "./service.js";
const fail=(code:string,statusCode=409)=>Object.assign(new Error(code),{statusCode});
type Allocation={liabilityAccountId:string;amountMinor:string};
async function outstandingByAccount(tenantId:string,tx:any,ids:string[]){
 const rows=await sequelize.query<any>(`SELECT a.id,COALESCE(SUM(jl.credit_minor-jl.debit_minor),0)::text AS outstanding_minor
  FROM finance.journal_lines jl
  JOIN finance.journal_entries j ON j.id=jl.journal_entry_id AND j.tenant_id=jl.tenant_id
  JOIN finance.accounts a ON a.id=jl.account_id AND a.tenant_id=jl.tenant_id
  WHERE jl.tenant_id=:tenantId AND j.status='posted'
   AND j.source_type IN ('supplier_payment','supplier_tds_payment')
   AND a.account_type='liability' AND a.id IN (:ids)
  GROUP BY a.id`,
  {replacements:{tenantId,ids},type:QueryTypes.SELECT,transaction:tx});
 return new Map(rows.map((r:any)=>[r.id,BigInt(r.outstanding_minor)]));
}
export async function createSupplierTdsPaymentRequest(tenantId:string,userId:string,input:{
 challanReference:string;paymentReference:string;paymentDate:string;bankAccountCode:string;allocations:Allocation[];
}){
 const challan=input.challanReference.trim(),reference=input.paymentReference.trim();
 if(challan.length<4||reference.length<4||!input.allocations.length||input.allocations.length>20)throw fail("SUPPLIER_TDS_PAYMENT_INPUT_INVALID",400);
 if(input.allocations.some(a=>!/^\\d{1,14}$/.test(a.amountMinor)||BigInt(a.amountMinor)<=0n))throw fail("SUPPLIER_TDS_PAYMENT_ALLOCATION_INVALID",400);
 if(new Set(input.allocations.map(a=>a.liabilityAccountId)).size!==input.allocations.length)throw fail("SUPPLIER_TDS_PAYMENT_DUPLICATE_ACCOUNT",400);
 const total=input.allocations.reduce((sum,a)=>sum+BigInt(a.amountMinor),0n);
 return withTenantTransaction(tenantId,async tx=>{
  const settings=await sequelize.query<any>("SELECT functional_currency_code FROM finance.tenant_settings WHERE tenant_id=:tenantId",{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  if(!settings.length)throw fail("FINANCE_NOT_INITIALIZED",409);
  const currency=String(settings[0].functional_currency_code).trim();
  const bank=await sequelize.query<any>("SELECT id FROM finance.accounts WHERE tenant_id=:tenantId AND code=:code AND account_type='asset' AND is_active=true",{replacements:{tenantId,code:input.bankAccountCode},type:QueryTypes.SELECT,transaction:tx});
  if(!bank.length)throw fail("SUPPLIER_TDS_BANK_ACCOUNT_INVALID",400);
  const ids=input.allocations.map(a=>a.liabilityAccountId);
  const liability=await sequelize.query<any>(`SELECT a.id FROM finance.accounts a
   WHERE a.tenant_id=:tenantId AND a.id IN (:ids) AND a.account_type='liability' AND a.is_active=true
    AND EXISTS(SELECT 1 FROM finance.supplier_payments p WHERE p.tenant_id=a.tenant_id AND p.tds_account_id=a.id AND p.tds_functional_minor>0)`,
   {replacements:{tenantId,ids},type:QueryTypes.SELECT,transaction:tx});
  if(liability.length!==ids.length)throw fail("SUPPLIER_TDS_LIABILITY_ACCOUNT_INVALID",400);
  const outstanding=await outstandingByAccount(tenantId,tx,ids);
  for(const allocation of input.allocations)if(BigInt(allocation.amountMinor)>(outstanding.get(allocation.liabilityAccountId)??0n))throw fail("SUPPLIER_TDS_PAYMENT_EXCEEDS_OUTSTANDING",409);
  const request=await sequelize.query<any>(`INSERT INTO finance.supplier_tds_payment_requests(tenant_id,challan_reference,payment_reference,payment_date,bank_account_code,currency_code,amount_minor,requested_by)
   VALUES(:tenantId,:challan,:reference,:date,:bank,:currency,:amount,:userId)
   RETURNING id,status,amount_minor::text AS "amountMinor",currency_code AS "currencyCode",created_at AS "createdAt"`,
   {replacements:{tenantId,challan,reference,date:input.paymentDate,bank:input.bankAccountCode,currency,amount:total.toString(),userId},type:QueryTypes.SELECT,transaction:tx});
  for(const allocation of input.allocations)await sequelize.query(`INSERT INTO finance.supplier_tds_payment_allocations(tenant_id,request_id,liability_account_id,amount_minor)
   VALUES(:tenantId,:requestId,:accountId,:amount)`,
   {replacements:{tenantId,requestId:request[0].id,accountId:allocation.liabilityAccountId,amount:allocation.amountMinor},transaction:tx});
  await sequelize.query(`INSERT INTO finance.supplier_tds_payment_events(tenant_id,request_id,actor_user_id,event_type,metadata)
   VALUES(:tenantId,:requestId,:userId,'requested',CAST(:metadata AS jsonb))`,
   {replacements:{tenantId,requestId:request[0].id,userId,metadata:JSON.stringify({challanReference:challan,paymentReference:reference,paymentDate:input.paymentDate,bankAccountCode:input.bankAccountCode,currencyCode:currency,amountMinor:total.toString(),allocations:input.allocations})},transaction:tx});
  return request[0];
 });
}
export async function reviewSupplierTdsPaymentRequest(tenantId:string,userId:string,requestId:string,input:{decision:"approved"|"rejected";note:string}){
 const note=input.note.trim();if(note.length<5)throw fail("SUPPLIER_TDS_PAYMENT_REVIEW_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const requests=await sequelize.query<any>(`SELECT id,requested_by AS "requestedBy",challan_reference AS "challanReference",
   payment_date::text AS "paymentDate",bank_account_code AS "bankAccountCode",currency_code AS "currencyCode",
   amount_minor::text AS "amountMinor",status
   FROM finance.supplier_tds_payment_requests WHERE tenant_id=:tenantId AND id=:requestId FOR UPDATE`,
   {replacements:{tenantId,requestId},type:QueryTypes.SELECT,transaction:tx});
  if(!requests.length)throw fail("SUPPLIER_TDS_PAYMENT_REQUEST_NOT_FOUND",404);
  const r=requests[0];if(r.requestedBy===userId)throw fail("SUPPLIER_TDS_PAYMENT_MAKER_CANNOT_REVIEW",403);
  if(r.status!=="pending")throw fail("SUPPLIER_TDS_PAYMENT_NOT_PENDING",409);
  const allocations=await sequelize.query<any>(`SELECT liability_account_id AS "liabilityAccountId",amount_minor::text AS "amountMinor"
   FROM finance.supplier_tds_payment_allocations WHERE tenant_id=:tenantId AND request_id=:requestId ORDER BY liability_account_id FOR UPDATE`,
   {replacements:{tenantId,requestId},type:QueryTypes.SELECT,transaction:tx});
  if(!allocations.length||allocations.reduce((sum:bigint,a:any)=>sum+BigInt(a.amountMinor),0n)!==BigInt(r.amountMinor))throw fail("SUPPLIER_TDS_PAYMENT_ALLOCATION_TOTAL_MISMATCH",409);
  let journal:any=null;
  if(input.decision==="approved"){
   const outstanding=await outstandingByAccount(tenantId,tx,allocations.map((a:any)=>a.liabilityAccountId));
   for(const a of allocations)if(BigInt(a.amountMinor)>(outstanding.get(a.liabilityAccountId)??0n))throw fail("SUPPLIER_TDS_PAYMENT_EXCEEDS_OUTSTANDING",409);
   journal=await postSupplierTdsPaymentJournalInTransaction(tx,tenantId,userId,{requestId,paymentDate:r.paymentDate,challanReference:r.challanReference,bankAccountCode:r.bankAccountCode,currencyCode:r.currencyCode,allocations});
  }
  await sequelize.query(`UPDATE finance.supplier_tds_payment_requests SET status=:status,reviewed_by=:userId,reviewed_at=now(),review_note=:note,journal_entry_id=:journalId
   WHERE tenant_id=:tenantId AND id=:requestId`,
   {replacements:{tenantId,requestId,status:input.decision,userId,note,journalId:journal?.id??null},transaction:tx});
  await sequelize.query(`INSERT INTO finance.supplier_tds_payment_events(tenant_id,request_id,actor_user_id,event_type,metadata)
   VALUES(:tenantId,:requestId,:userId,:event,CAST(:metadata AS jsonb))`,
   {replacements:{tenantId,requestId,userId,event:input.decision,metadata:JSON.stringify({note,journalEntryId:journal?.id??null,journalNumber:journal?.journalNumber??null})},transaction:tx});
  return {requestId,status:input.decision,journalEntryId:journal?.id??null,journalNumber:journal?.journalNumber??null};
 });
}
export async function listSupplierTdsPaymentRequests(tenantId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT r.id,r.challan_reference AS "challanReference",r.payment_reference AS "paymentReference",
  r.payment_date AS "paymentDate",r.bank_account_code AS "bankAccountCode",r.currency_code AS "currencyCode",
  r.amount_minor::text AS "amountMinor",r.status,r.requested_by AS "requestedBy",r.reviewed_by AS "reviewedBy",
  r.reviewed_at AS "reviewedAt",r.review_note AS "reviewNote",r.journal_entry_id AS "journalEntryId",
  j.journal_number AS "journalNumber",COALESCE(json_agg(json_build_object('liabilityAccountId',a.liability_account_id,'accountCode',fa.code,'amountMinor',a.amount_minor::text))
   FILTER(WHERE a.id IS NOT NULL),'[]'::json) AS allocations
  FROM finance.supplier_tds_payment_requests r
  LEFT JOIN finance.supplier_tds_payment_allocations a ON a.tenant_id=r.tenant_id AND a.request_id=r.id
  LEFT JOIN finance.accounts fa ON fa.id=a.liability_account_id AND fa.tenant_id=a.tenant_id
  LEFT JOIN finance.journal_entries j ON j.tenant_id=r.tenant_id AND j.id=r.journal_entry_id
  WHERE r.tenant_id=:tenantId GROUP BY r.id,j.journal_number ORDER BY r.created_at DESC LIMIT 100`,
  {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx}));
}

export async function listOutstandingSupplierTdsLiabilityAccounts(tenantId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT a.id,a.code,a.name,
  COALESCE(SUM(jl.credit_minor-jl.debit_minor),0)::text AS "outstandingMinor"
  FROM finance.accounts a
  JOIN finance.journal_lines jl ON jl.account_id=a.id AND jl.tenant_id=a.tenant_id
  JOIN finance.journal_entries j ON j.id=jl.journal_entry_id AND j.tenant_id=jl.tenant_id
  WHERE a.tenant_id=:tenantId AND a.account_type='liability'
   AND a.id IN (SELECT DISTINCT tds_account_id FROM finance.supplier_payments WHERE tenant_id=:tenantId AND tds_account_id IS NOT NULL)
   AND j.status='posted' AND j.source_type IN ('supplier_payment','supplier_tds_payment')
  GROUP BY a.id,a.code,a.name HAVING SUM(jl.credit_minor-jl.debit_minor)>0
  ORDER BY a.code`,{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx}));
}
