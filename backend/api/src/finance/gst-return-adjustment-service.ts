import {createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
const fail=(code:string,statusCode=409)=>Object.assign(new Error(code),{statusCode});
type Input={
 adjustmentType:"customer_credit_note"|"customer_debit_note"|"supplier_credit_note"|"supplier_debit_note"|"prior_period_correction"|"advance_adjustment"|"other";
 taxSide:"output"|"input";direction:"increase"|"decrease";adjustmentDate:string;returnPeriod:string;originalReturnPeriod?:string|null;
 taxableMinor:string;cgstMinor:string;sgstMinor:string;igstMinor:string;cessMinor:string;hsnSacCode?:string|null;
 sourceReference:string;evidenceReference:string;note:string;idempotencyKey:string;
};
const amountKeys=["taxableMinor","cgstMinor","sgstMinor","igstMinor","cessMinor"] as const;
const validPeriod=(v:string)=>/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(v);
export async function createGstReturnAdjustment(tenantId:string,userId:string,input:Input){
 if((input.adjustmentType==="customer_credit_note"||input.adjustmentType==="customer_debit_note")&&input.taxSide!=="output")throw fail("GST_RETURN_ADJUSTMENT_TAX_SIDE_INVALID",400);
 if((input.adjustmentType==="supplier_credit_note"||input.adjustmentType==="supplier_debit_note")&&input.taxSide!=="input")throw fail("GST_RETURN_ADJUSTMENT_TAX_SIDE_INVALID",400);
 if((input.adjustmentType==="customer_credit_note"&&input.direction!=="decrease")||(input.adjustmentType==="customer_debit_note"&&input.direction!=="increase")||
    (input.adjustmentType==="supplier_credit_note"&&input.direction!=="decrease")||(input.adjustmentType==="supplier_debit_note"&&input.direction!=="increase"))
  throw fail("GST_RETURN_ADJUSTMENT_DIRECTION_INVALID",400);
 if(!validPeriod(input.returnPeriod)||String(input.adjustmentDate).slice(0,7)!==input.returnPeriod)throw fail("GST_RETURN_ADJUSTMENT_PERIOD_INVALID",400);
 if(input.originalReturnPeriod&&!validPeriod(input.originalReturnPeriod))throw fail("GST_RETURN_ADJUSTMENT_ORIGINAL_PERIOD_INVALID",400);
 if(input.adjustmentType==="prior_period_correction"&&!input.originalReturnPeriod)throw fail("GST_RETURN_ADJUSTMENT_ORIGINAL_PERIOD_REQUIRED",400);
 if(input.originalReturnPeriod&&input.originalReturnPeriod>=input.returnPeriod)throw fail("GST_RETURN_ADJUSTMENT_ORIGINAL_PERIOD_MUST_PRECEDE_RETURN_PERIOD",400);
 if(amountKeys.some(k=>!/^[0-9]{1,14}$/.test(input[k])))throw fail("GST_RETURN_ADJUSTMENT_AMOUNT_INVALID",400);
 const taxable=BigInt(input.taxableMinor),cgst=BigInt(input.cgstMinor),sgst=BigInt(input.sgstMinor),igst=BigInt(input.igstMinor),cess=BigInt(input.cessMinor);
 const tax=cgst+sgst+igst+cess;if(taxable+tax<=0n)throw fail("GST_RETURN_ADJUSTMENT_AMOUNT_REQUIRED",400);
 const hsn=input.hsnSacCode?.trim()||null;if(hsn&&!/^[0-9]{4}([0-9]{2}([0-9]{2})?)?$/.test(hsn))throw fail("GST_RETURN_ADJUSTMENT_HSN_SAC_INVALID",400);
 const source=input.sourceReference.trim(),evidence=input.evidenceReference.trim(),note=input.note.trim(),key=input.idempotencyKey.trim();
 if(source.length<2||source.length>180||evidence.length<4||evidence.length>240||note.length<5||note.length>500||key.length<12||key.length>160)throw fail("GST_RETURN_ADJUSTMENT_EVIDENCE_REQUIRED",400);
 const fingerprint=createHash("sha256").update(JSON.stringify({adjustmentType:input.adjustmentType,taxSide:input.taxSide,direction:input.direction,adjustmentDate:input.adjustmentDate,
  returnPeriod:input.returnPeriod,originalReturnPeriod:input.originalReturnPeriod??null,taxableMinor:taxable.toString(),cgstMinor:cgst.toString(),
  sgstMinor:sgst.toString(),igstMinor:igst.toString(),cessMinor:cess.toString(),hsnSacCode:hsn,sourceReference:source,evidenceReference:evidence,note})).digest("hex");
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",{replacements:{key:tenantId+":gst-return-adjustment:"+key},transaction:tx});
  const prior=await sequelize.query<any>(`SELECT id,status,request_fingerprint AS "requestFingerprint" FROM finance.gst_return_adjustments WHERE tenant_id=:tenantId AND idempotency_key=:key`,
   {replacements:{tenantId,key},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].requestFingerprint!==fingerprint)throw fail("GST_RETURN_ADJUSTMENT_IDEMPOTENCY_CONFLICT",409);return {...prior[0],replayed:true};}
  const settings=await sequelize.query<any>("SELECT functional_currency_code FROM finance.tenant_settings WHERE tenant_id=:tenantId",{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  if(!settings.length)throw fail("FINANCE_NOT_INITIALIZED",409);
  const rows=await sequelize.query<any>(`INSERT INTO finance.gst_return_adjustments(tenant_id,adjustment_type,tax_side,direction,adjustment_date,return_period,original_return_period,
   currency_code,taxable_minor,cgst_minor,sgst_minor,igst_minor,cess_minor,tax_minor,hsn_sac_code,source_reference,evidence_reference,note,
   idempotency_key,request_fingerprint,requested_by)
   VALUES(:tenantId,:type,:taxSide,:direction,:date,:period,:originalPeriod,:currency,:taxable,:cgst,:sgst,:igst,:cess,:tax,:hsn,:source,:evidence,:note,:key,:fingerprint,:userId)
   RETURNING id,status,adjustment_type AS "adjustmentType",direction,adjustment_date AS "adjustmentDate",return_period AS "returnPeriod",
    currency_code AS "currencyCode",taxable_minor::text AS "taxableMinor",tax_minor::text AS "taxMinor",created_at AS "createdAt"`,
   {replacements:{tenantId,type:input.adjustmentType,taxSide:input.taxSide,direction:input.direction,date:input.adjustmentDate,period:input.returnPeriod,originalPeriod:input.originalReturnPeriod??null,
    currency:String(settings[0].functional_currency_code).trim(),taxable:taxable.toString(),cgst:cgst.toString(),sgst:sgst.toString(),igst:igst.toString(),cess:cess.toString(),
    tax:tax.toString(),hsn,source,evidence,note,key,fingerprint,userId},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`INSERT INTO finance.gst_return_adjustment_events(tenant_id,adjustment_id,actor_user_id,event_type,metadata)
   VALUES(:tenantId,:id,:userId,'created',CAST(:metadata AS jsonb))`,
   {replacements:{tenantId,id:rows[0].id,userId,metadata:JSON.stringify({adjustmentType:input.adjustmentType,direction:input.direction,returnPeriod:input.returnPeriod,originalReturnPeriod:input.originalReturnPeriod??null,sourceReference:source,evidenceReference:evidence,note})},transaction:tx});
  return {...rows[0],replayed:false};
 });
}
export async function reviewGstReturnAdjustment(tenantId:string,userId:string,id:string,input:{decision:"approved"|"rejected";note:string}){
 const note=input.note.trim();if(note.length<5||note.length>500)throw fail("GST_RETURN_ADJUSTMENT_REVIEW_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT id,requested_by AS "requestedBy",status FROM finance.gst_return_adjustments WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,
   {replacements:{tenantId,id},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("GST_RETURN_ADJUSTMENT_NOT_FOUND",404);
  if(rows[0].requestedBy===userId)throw fail("GST_RETURN_ADJUSTMENT_MAKER_CANNOT_REVIEW",403);
  if(rows[0].status!=="pending")throw fail("GST_RETURN_ADJUSTMENT_NOT_PENDING",409);
  await sequelize.query(`UPDATE finance.gst_return_adjustments SET status=:decision,reviewed_by=:userId,reviewed_at=now(),review_note=:note,updated_at=now()
   WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,id,decision:input.decision,userId,note},transaction:tx});
  await sequelize.query(`INSERT INTO finance.gst_return_adjustment_events(tenant_id,adjustment_id,actor_user_id,event_type,metadata)
   VALUES(:tenantId,:id,:userId,:event,CAST(:metadata AS jsonb))`,
   {replacements:{tenantId,id,userId,event:input.decision,metadata:JSON.stringify({decision:input.decision,note})},transaction:tx});
  return {adjustmentId:id,status:input.decision};
 });
}
export async function listGstReturnAdjustments(tenantId:string,input:{from:string;to:string}){
 if(input.to<input.from||new Date(input.to).getTime()-new Date(input.from).getTime()>366*86400000)throw fail("GST_RETURN_ADJUSTMENT_DATE_RANGE_INVALID",400);
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id,adjustment_type AS "adjustmentType",tax_side AS "taxSide",direction,adjustment_date AS "adjustmentDate",
  return_period AS "returnPeriod",original_return_period AS "originalReturnPeriod",currency_code AS "currencyCode",
  taxable_minor::text AS "taxableMinor",cgst_minor::text AS "cgstMinor",sgst_minor::text AS "sgstMinor",igst_minor::text AS "igstMinor",
  cess_minor::text AS "cessMinor",tax_minor::text AS "taxMinor",hsn_sac_code AS "hsnSacCode",source_reference AS "sourceReference",
  evidence_reference AS "evidenceReference",note,status,requested_by AS "requestedBy",reviewed_by AS "reviewedBy",review_note AS "reviewNote",
  created_at AS "createdAt",reviewed_at AS "reviewedAt"
  FROM finance.gst_return_adjustments WHERE tenant_id=:tenantId AND adjustment_date BETWEEN :from AND :to
  ORDER BY adjustment_date DESC,created_at DESC LIMIT 500`,{replacements:{tenantId,from:input.from,to:input.to},type:QueryTypes.SELECT,transaction:tx}));
}
