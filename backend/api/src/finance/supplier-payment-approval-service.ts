import {createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {paySupplierInvoice} from "./service.js";
const fail=(message:string,statusCode=409)=>Object.assign(new Error(message),{statusCode});
type Payload={invoiceId:string;paymentDate:string;amountMinor:string;paymentAccountCode:string;reference?:string|null;idempotencyKey:string;tdsBaseMinor:string;tdsSection?:string;tdsRateBasisPoints:number;tdsAccountCode?:string;tdsCertificateNumber?:string;tdsRuleId?:string;tdsRuleSnapshot?:Record<string,unknown>;tdsCertificateId?:string};
const hash=(p:Payload)=>createHash("sha256").update(JSON.stringify(p)).digest("hex");
export async function createSupplierPaymentApprovalRequest(tenantId:string,userId:string,payload:Payload){
 const fingerprint=hash(payload);
 return withTenantTransaction(tenantId,async tx=>{
  const old=await sequelize.query<any>(`SELECT id,status,request_fingerprint AS "fingerprint" FROM finance.supplier_payment_approval_requests WHERE tenant_id=:tenantId AND idempotency_key=:key`,{replacements:{tenantId,key:payload.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(old.length){if(old[0].fingerprint!==fingerprint)throw fail("SUPPLIER_PAYMENT_APPROVAL_IDEMPOTENCY_CONFLICT");return {requestId:old[0].id,status:old[0].status,replayed:true};}
  const inv=await sequelize.query<any>(`SELECT id,supplier_id AS "supplierId",status,approval_status AS "approvalStatus" FROM finance.supplier_invoices WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,{replacements:{tenantId,id:payload.invoiceId},type:QueryTypes.SELECT,transaction:tx});
  if(!inv.length||!["posted","partially_paid"].includes(inv[0].status))throw fail("POSTED_SUPPLIER_INVOICE_NOT_FOUND",404);
  if(inv[0].approvalStatus!=="approved")throw fail("SUPPLIER_INVOICE_APPROVAL_REQUIRED");
  payload.tdsBaseMinor="0";payload.tdsSection=undefined;payload.tdsRateBasisPoints=0;payload.tdsAccountCode=undefined;payload.tdsCertificateNumber=undefined;payload.tdsCertificateId=undefined;payload.tdsRuleSnapshot=undefined;
  if(payload.tdsRuleId){
   await sequelize.query(`SELECT id FROM procurement.suppliers WHERE tenant_id=:tenantId AND id=:supplierId FOR UPDATE`,{replacements:{tenantId,supplierId:inv[0].supplierId},type:QueryTypes.SELECT,transaction:tx});
   const rules=await sequelize.query<any>(`SELECT r.id,r.section_code AS "sectionCode",r.rate_basis_points AS "rateBasisPoints",r.rate_without_pan_basis_points AS "rateWithoutPanBasisPoints",r.pan_policy AS "panPolicy",r.threshold_minor::text AS "thresholdMinor",r.liability_account_id AS "liabilityAccountId",a.code AS "liabilityAccountCode"
    FROM finance.supplier_tds_rules r JOIN finance.accounts a ON a.id=r.liability_account_id AND a.tenant_id=r.tenant_id
    WHERE r.tenant_id=:tenantId AND r.id=:ruleId AND r.enabled=true AND r.effective_from<=:date AND (r.effective_to IS NULL OR r.effective_to>=:date) FOR SHARE`,
    {replacements:{tenantId,ruleId:payload.tdsRuleId,date:payload.paymentDate},type:QueryTypes.SELECT,transaction:tx});
   if(!rules.length)throw fail("SUPPLIER_TDS_RULE_NOT_ACTIVE_FOR_PAYMENT_DATE",400);
   const panRows=await sequelize.query<any>(`SELECT status,pan_masked AS "panMasked",legal_entity_type AS "legalEntityType" FROM procurement.supplier_tax_profiles WHERE tenant_id=:tenantId AND supplier_id=:supplierId FOR SHARE`,{replacements:{tenantId,supplierId:inv[0].supplierId},type:QueryTypes.SELECT,transaction:tx});
   const panProfile=panRows[0]??null,panAccepted=panProfile?.status==="accepted",panPolicy=rules[0].panPolicy??"optional";
   if(panPolicy==="require_finance_accepted_pan"&&!panAccepted)throw fail("SUPPLIER_PAN_PROFILE_REQUIRED",409);
   const noPanRate=rules[0].rateWithoutPanBasisPoints===null?null:BigInt(rules[0].rateWithoutPanBasisPoints);
   if(!panAccepted&&panPolicy==="apply_no_pan_rate"&&noPanRate===null)throw fail("SUPPLIER_TDS_NO_PAN_RATE_REQUIRED",409);
   const year=Number(payload.paymentDate.slice(0,4))-(payload.paymentDate.slice(5,7)>="04"?0:1),from=`${year}-04-01`,to=`${year+1}-04-01`;
   const paid=await sequelize.query<any>(`SELECT COALESCE(SUM(p.tds_base_minor),0)::text AS total FROM finance.supplier_payments p JOIN finance.supplier_invoices i ON i.id=p.invoice_id AND i.tenant_id=p.tenant_id WHERE p.tenant_id=:tenantId AND i.supplier_id=:supplierId AND p.tds_section=:section AND p.payment_date>=:from AND p.payment_date<:to`,
    {replacements:{tenantId,supplierId:inv[0].supplierId,section:rules[0].sectionCode,from,to},type:QueryTypes.SELECT,transaction:tx});
   const prior=BigInt(paid[0].total),gross=BigInt(payload.amountMinor),threshold=BigInt(rules[0].thresholdMinor);
   const taxable=(prior+gross>threshold?prior+gross-threshold:0n)-(prior>threshold?prior-threshold:0n);
   const rate=!panAccepted&&panPolicy==="apply_no_pan_rate"?noPanRate!:BigInt(rules[0].rateBasisPoints);
   payload.tdsBaseMinor=taxable.toString();payload.tdsSection=taxable>0n?rules[0].sectionCode:undefined;
   let effectiveRate=rate;
   let certificateSnapshot:Record<string,unknown>={};
   if(taxable>0n&&panAccepted){
    const certs=await sequelize.query<any>(`SELECT id,certificate_number AS "certificateNumber",authorized_rate_basis_points AS "rateBasisPoints",max_base_minor::text AS "maxBaseMinor"
     FROM finance.supplier_tds_certificates WHERE tenant_id=:tenantId AND supplier_id=:supplierId AND section_code=:section AND status='verified' AND valid_from<=:date AND valid_to>=:date
     ORDER BY verified_at DESC LIMIT 2 FOR UPDATE`,
     {replacements:{tenantId,supplierId:inv[0].supplierId,section:rules[0].sectionCode,date:payload.paymentDate},type:QueryTypes.SELECT,transaction:tx});
    if(certs.length>1)throw fail("SUPPLIER_TDS_CERTIFICATE_AMBIGUOUS");
    if(certs.length===1){
     const cert=certs[0],used=await sequelize.query<any>(`SELECT COALESCE(SUM(p.tds_base_minor),0)::text AS total FROM finance.supplier_payments p WHERE p.tenant_id=:tenantId AND p.tds_rule_snapshot->>'certificateId'=:certificateId`,
      {replacements:{tenantId,certificateId:cert.id},type:QueryTypes.SELECT,transaction:tx});
     const consumed=BigInt(used[0].total),cap=cert.maxBaseMinor==null?null:BigInt(cert.maxBaseMinor);
     if(cap!==null&&consumed+taxable>cap)throw fail("SUPPLIER_TDS_CERTIFICATE_CAP_EXCEEDED",409);
     effectiveRate=BigInt(cert.rateBasisPoints);
     payload.tdsCertificateNumber=cert.certificateNumber;payload.tdsCertificateId=cert.id;
     certificateSnapshot={certificateId:cert.id,certificateNumber:cert.certificateNumber,certificateRateBasisPoints:Number(effectiveRate),certificateBaseConsumedMinor:consumed.toString(),certificateMaxBaseMinor:cap?.toString()??null};
    }
   }
   const effectiveTds=(taxable*effectiveRate+5000n)/10000n;
   payload.tdsRateBasisPoints=taxable>0n?Number(effectiveRate):0;
   payload.tdsAccountCode=effectiveTds>0n?rules[0].liabilityAccountCode:undefined;
   payload.tdsRuleSnapshot={ruleId:rules[0].id,sectionCode:rules[0].sectionCode,panPolicy,supplierPanStatus:panProfile?.status??"not_provided",supplierPanMasked:panProfile?.panMasked??null,supplierLegalEntityType:panProfile?.legalEntityType??null,ruleRateBasisPoints:Number(rules[0].rateBasisPoints),noPanRateBasisPoints:noPanRate===null?null:Number(noPanRate),effectiveRateBasisPoints:Number(effectiveRate),thresholdMinor:threshold.toString(),financialYearStart:from,priorSupplierPaymentsMinor:prior.toString(),taxableBaseMinor:taxable.toString(),tdsAmountMinor:effectiveTds.toString(),liabilityAccountId:rules[0].liabilityAccountId,...certificateSnapshot};
  }
    const rows=await sequelize.query<any>(`INSERT INTO finance.supplier_payment_approval_requests(tenant_id,invoice_id,requested_by,idempotency_key,request_fingerprint,payload) VALUES(:tenantId,:invoiceId,:userId,:key,:fingerprint,CAST(:payload AS jsonb)) RETURNING id,status`,{replacements:{tenantId,invoiceId:payload.invoiceId,userId,key:payload.idempotencyKey,fingerprint,payload:JSON.stringify(payload)},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`INSERT INTO finance.supplier_payment_approval_events(tenant_id,request_id,actor_user_id,decision,note) VALUES(:tenantId,:id,:userId,'requested','Supplier payment approval requested')`,{replacements:{tenantId,id:rows[0].id,userId},transaction:tx});
  return {requestId:rows[0].id,status:rows[0].status,replayed:false};
 });
}
export async function reviewSupplierPaymentApprovalRequest(tenantId:string,userId:string,id:string,input:{decision:"approved"|"rejected";note:string}){
 const note=input.note.trim();if(note.length<5||note.length>500)throw fail("SUPPLIER_PAYMENT_APPROVAL_NOTE_REQUIRED",400);
 const result=await withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT id,requested_by AS "requestedBy",reviewed_by AS "reviewedBy",status,payload FROM finance.supplier_payment_approval_requests WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,{replacements:{tenantId,id},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("SUPPLIER_PAYMENT_APPROVAL_REQUEST_NOT_FOUND",404);const r=rows[0];
  if(r.requestedBy===userId)throw fail("SUPPLIER_PAYMENT_MAKER_CANNOT_APPROVE_OWN_REQUEST",403);
  if(r.status==="pending"){
   await sequelize.query(`UPDATE finance.supplier_payment_approval_requests SET status=:decision,reviewed_by=:userId,reviewed_at=now(),review_note=:note,updated_at=now() WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,id,userId,decision:input.decision,note},transaction:tx});
   await sequelize.query(`INSERT INTO finance.supplier_payment_approval_events(tenant_id,request_id,actor_user_id,decision,note) VALUES(:tenantId,:id,:userId,:decision,:note)`,{replacements:{tenantId,id,userId,decision:input.decision,note},transaction:tx});
   return {status:input.decision,payload:r.payload,replayed:false};
  }
  if(r.status===input.decision&&r.reviewedBy===userId)return {status:r.status,payload:r.payload,replayed:true};
  throw fail("SUPPLIER_PAYMENT_APPROVAL_ALREADY_REVIEWED");
 });
 if(result.status==="rejected")return {requestId:id,status:"rejected",replayed:result.replayed};
 const payload=(typeof result.payload==="string"?JSON.parse(result.payload):result.payload) as Payload;
 const payment=await paySupplierInvoice(tenantId,userId,payload);
 return {requestId:id,status:"approved",payment,replayed:result.replayed};
}
export async function listSupplierPaymentApprovalRequests(tenantId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT r.id AS "requestId",r.invoice_id AS "invoiceId",i.invoice_number AS "invoiceNumber",s.name AS "supplierName",r.status,r.requested_by AS "requestedBy",r.reviewed_by AS "reviewedBy",r.reviewed_at AS "reviewedAt",r.review_note AS "reviewNote",r.created_at AS "createdAt",r.payload->>'amountMinor' AS "amountMinor",r.payload->>'paymentDate' AS "paymentDate" FROM finance.supplier_payment_approval_requests r JOIN finance.supplier_invoices i ON i.id=r.invoice_id AND i.tenant_id=r.tenant_id JOIN procurement.suppliers s ON s.id=i.supplier_id AND s.tenant_id=i.tenant_id WHERE r.tenant_id=:tenantId ORDER BY r.created_at DESC LIMIT 200`,{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx}));
}
