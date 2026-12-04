import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
const fail=(message:string,statusCode=409)=>Object.assign(new Error(message),{statusCode});
type RuleInput={sectionCode:string;description:string;rateBasisPoints:number;thresholdMinor:string;effectiveFrom:string;effectiveTo?:string|null;liabilityAccountCode:string;enabled?:boolean;panPolicy?:"optional"|"require_finance_accepted_pan"|"apply_no_pan_rate";rateWithoutPanBasisPoints?:number|null};
export async function createSupplierTdsRule(tenantId:string,userId:string,input:RuleInput){
 const section=input.sectionCode.trim().toUpperCase();
 if(!/^[A-Z0-9]{2,20}$/.test(section)||BigInt(input.thresholdMinor)<0n||input.rateBasisPoints<1||input.rateBasisPoints>10000)throw fail("SUPPLIER_TDS_RULE_INVALID",400);
 const panPolicy=input.panPolicy??"optional",noPanRate=input.rateWithoutPanBasisPoints??null;
 if(panPolicy==="apply_no_pan_rate"&&(noPanRate===null||noPanRate<1||noPanRate>10000))throw fail("SUPPLIER_TDS_NO_PAN_RATE_REQUIRED",400);
 if(noPanRate!==null&&(noPanRate<1||noPanRate>10000))throw fail("SUPPLIER_TDS_NO_PAN_RATE_INVALID",400);
 if(input.effectiveTo&&input.effectiveTo<input.effectiveFrom)throw fail("SUPPLIER_TDS_RULE_DATE_RANGE_INVALID",400);
 return withTenantTransaction(tenantId,async tx=>{
  const accounts=await sequelize.query<any>(`SELECT id FROM finance.accounts WHERE tenant_id=:tenantId AND code=:code AND account_type='liability' AND is_active=true`,{replacements:{tenantId,code:input.liabilityAccountCode},type:QueryTypes.SELECT,transaction:tx});
  if(!accounts.length)throw fail("SUPPLIER_TDS_LIABILITY_ACCOUNT_REQUIRED",400);
  const overlaps=await sequelize.query<any>(`SELECT id FROM finance.supplier_tds_rules WHERE tenant_id=:tenantId AND section_code=:section AND enabled=true AND daterange(effective_from,COALESCE(effective_to+1,'infinity'::date),'[)') && daterange(:from::date,COALESCE(:to::date+1,'infinity'::date),'[)') FOR UPDATE`,{replacements:{tenantId,section,from:input.effectiveFrom,to:input.effectiveTo??null},type:QueryTypes.SELECT,transaction:tx});
  if(overlaps.length)throw fail("SUPPLIER_TDS_RULE_EFFECTIVE_DATE_OVERLAP",409);
  const rows=await sequelize.query<any>(`INSERT INTO finance.supplier_tds_rules(tenant_id,section_code,description,rate_basis_points,rate_without_pan_basis_points,pan_policy,threshold_minor,effective_from,effective_to,liability_account_id,enabled,created_by)
   VALUES(:tenantId,:section,:description,:rate,:noPanRate,:panPolicy,:threshold,:from,:to,:account,:enabled,:userId)
   RETURNING id,section_code AS "sectionCode",description,rate_basis_points AS "rateBasisPoints",rate_without_pan_basis_points AS "rateWithoutPanBasisPoints",pan_policy AS "panPolicy",threshold_minor::text AS "thresholdMinor",effective_from AS "effectiveFrom",effective_to AS "effectiveTo",liability_account_id AS "liabilityAccountId",enabled`,
   {replacements:{tenantId,section,description:input.description.trim(),rate:input.rateBasisPoints,noPanRate,panPolicy,threshold:input.thresholdMinor,from:input.effectiveFrom,to:input.effectiveTo??null,account:accounts[0].id,enabled:input.enabled??true,userId},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`INSERT INTO finance.supplier_tds_rule_events(tenant_id,rule_id,actor_user_id,event_type,details) VALUES(:tenantId,:id,:userId,'created',CAST(:details AS jsonb))`,{replacements:{tenantId,id:rows[0].id,userId,details:JSON.stringify({sectionCode:section,rateBasisPoints:input.rateBasisPoints,panPolicy,rateWithoutPanBasisPoints:noPanRate,thresholdMinor:input.thresholdMinor,effectiveFrom:input.effectiveFrom,effectiveTo:input.effectiveTo??null})},transaction:tx});
  return rows[0];
 });
}
export async function listSupplierTdsRules(tenantId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT r.id,r.section_code AS "sectionCode",r.description,r.rate_basis_points AS "rateBasisPoints",r.rate_without_pan_basis_points AS "rateWithoutPanBasisPoints",r.pan_policy AS "panPolicy",r.threshold_minor::text AS "thresholdMinor",r.effective_from AS "effectiveFrom",r.effective_to AS "effectiveTo",a.code AS "liabilityAccountCode",r.enabled,r.created_at AS "createdAt" FROM finance.supplier_tds_rules r JOIN finance.accounts a ON a.id=r.liability_account_id AND a.tenant_id=r.tenant_id WHERE r.tenant_id=:tenantId ORDER BY r.section_code,r.effective_from DESC`,{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx}));
}
export async function previewSupplierTds(tenantId:string,input:{sectionCode:string;paymentDate:string;supplierId:string;taxableBaseMinor:string}){
 const base=BigInt(input.taxableBaseMinor);if(base<=0n)throw fail("SUPPLIER_TDS_BASE_INVALID",400);
 const section=input.sectionCode.trim().toUpperCase();
 return withTenantTransaction(tenantId,async tx=>{
  const rules=await sequelize.query<any>(`SELECT id,section_code AS "sectionCode",rate_basis_points AS "rateBasisPoints",rate_without_pan_basis_points AS "rateWithoutPanBasisPoints",pan_policy AS "panPolicy",threshold_minor::text AS "thresholdMinor",liability_account_id AS "liabilityAccountId"
   FROM finance.supplier_tds_rules WHERE tenant_id=:tenantId AND section_code=:section AND enabled=true AND effective_from<=:date AND (effective_to IS NULL OR effective_to>=:date) ORDER BY effective_from DESC LIMIT 2`,
   {replacements:{tenantId,section,date:input.paymentDate},type:QueryTypes.SELECT,transaction:tx});
  if(!rules.length)throw fail("SUPPLIER_TDS_RULE_NOT_FOUND_FOR_DATE",404);if(rules.length>1)throw fail("SUPPLIER_TDS_RULE_AMBIGUOUS");
  const panRows=await sequelize.query<any>(`SELECT status,pan_masked AS "panMasked",legal_entity_type AS "legalEntityType",pan_holder_type AS "panHolderType" FROM procurement.supplier_tax_profiles WHERE tenant_id=:tenantId AND supplier_id=:supplierId`,{replacements:{tenantId,supplierId:input.supplierId},type:QueryTypes.SELECT,transaction:tx});
  const panProfile=panRows[0]??null,panAccepted=panProfile?.status==="accepted",panPolicy=rules[0].panPolicy??"optional";
  if(panPolicy==="require_finance_accepted_pan"&&!panAccepted)throw fail("SUPPLIER_PAN_PROFILE_REQUIRED",409);
  let selectedRate=BigInt(rules[0].rateBasisPoints);
  if(!panAccepted&&panPolicy==="apply_no_pan_rate"){if(rules[0].rateWithoutPanBasisPoints===null)throw fail("SUPPLIER_TDS_NO_PAN_RATE_REQUIRED",409);selectedRate=BigInt(rules[0].rateWithoutPanBasisPoints);}
  const year=Number(input.paymentDate.slice(0,4))-(input.paymentDate.slice(5,7)>="04"?0:1),from=`${year}-04-01`,to=`${year+1}-04-01`;
  const paid=await sequelize.query<any>(`SELECT COALESCE(SUM(p.tds_base_minor),0)::text AS total FROM finance.supplier_payments p
   JOIN finance.supplier_invoices i ON i.id=p.invoice_id AND i.tenant_id=p.tenant_id
   WHERE p.tenant_id=:tenantId AND i.supplier_id=:supplierId AND p.tds_section=:section AND p.payment_date>=:from AND p.payment_date<:to`,
   {replacements:{tenantId,supplierId:input.supplierId,section,from,to},type:QueryTypes.SELECT,transaction:tx});
  const prior=BigInt(paid[0].total),threshold=BigInt(rules[0].thresholdMinor);
  const taxable=(prior+base>threshold?prior+base-threshold:0n)-(prior>threshold?prior-threshold:0n);
  let effectiveRate=selectedRate,certificate:any=null,certificateBaseConsumed=0n;
  if(taxable>0n&&panAccepted){
   const certs=await sequelize.query<any>(`SELECT id,certificate_number AS "certificateNumber",authorized_rate_basis_points AS "rateBasisPoints",max_base_minor::text AS "maxBaseMinor"
    FROM finance.supplier_tds_certificates WHERE tenant_id=:tenantId AND supplier_id=:supplierId AND section_code=:section
     AND status='verified' AND valid_from<=:date AND valid_to>=:date ORDER BY verified_at DESC LIMIT 2`,
    {replacements:{tenantId,supplierId:input.supplierId,section,date:input.paymentDate},type:QueryTypes.SELECT,transaction:tx});
   if(certs.length>1)throw fail("SUPPLIER_TDS_CERTIFICATE_AMBIGUOUS");
   if(certs.length===1){
    certificate=certs[0];effectiveRate=BigInt(certificate.rateBasisPoints);
    const used=await sequelize.query<any>(`SELECT COALESCE(SUM(p.tds_base_minor),0)::text AS total FROM finance.supplier_payments p
     WHERE p.tenant_id=:tenantId AND p.tds_rule_snapshot->>'certificateId'=:certificateId`,
     {replacements:{tenantId,certificateId:certificate.id},type:QueryTypes.SELECT,transaction:tx});
    certificateBaseConsumed=BigInt(used[0].total);
    if(certificate.maxBaseMinor!==null&&certificateBaseConsumed+taxable>BigInt(certificate.maxBaseMinor))throw fail("SUPPLIER_TDS_CERTIFICATE_CAP_EXCEEDED",409);
   }
  }
  const tds=(taxable*effectiveRate+5000n)/10000n;
  return {ruleId:rules[0].id,sectionCode:rules[0].sectionCode,rateBasisPoints:Number(effectiveRate),ruleRateBasisPoints:Number(rules[0].rateBasisPoints),panPolicy,supplierPanStatus:panProfile?.status??"not_provided",supplierPanMasked:panProfile?.panMasked??null,supplierLegalEntityType:panProfile?.legalEntityType??null,supplierPanHolderType:panProfile?.panHolderType??null,noPanRateBasisPoints:rules[0].rateWithoutPanBasisPoints===null?null:Number(rules[0].rateWithoutPanBasisPoints),effectiveRateBasisPoints:Number(effectiveRate),certificate:certificate?{id:certificate.id,certificateNumber:certificate.certificateNumber,authorizedRateBasisPoints:Number(effectiveRate),baseConsumedMinor:certificateBaseConsumed.toString(),maxBaseMinor:certificate.maxBaseMinor}:null,thresholdMinor:threshold.toString(),financialYearStart:from,priorSupplierPaymentsMinor:prior.toString(),taxableBaseMinor:taxable.toString(),tdsAmountMinor:tds.toString(),liabilityAccountId:tds>0n?rules[0].liabilityAccountId:null};
 });
}
