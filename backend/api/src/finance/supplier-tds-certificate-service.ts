import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
const fail=(message:string,statusCode=409)=>Object.assign(new Error(message),{statusCode});
type Input={supplierId:string;sectionCode:string;certificateNumber:string;authorizedRateBasisPoints:number;maxBaseMinor?:string|null;validFrom:string;validTo:string;evidenceReference:string};
export async function createSupplierTdsCertificate(tenantId:string,userId:string,input:Input){
 const section=input.sectionCode.trim().toUpperCase(),number=input.certificateNumber.trim();
 if(!/^[A-Z0-9]{2,20}$/.test(section)||!number||number.length>100||input.authorizedRateBasisPoints<0||input.authorizedRateBasisPoints>10000)throw fail("SUPPLIER_TDS_CERTIFICATE_INVALID",400);
 if(input.validTo<input.validFrom||input.evidenceReference.trim().length<4)throw fail("SUPPLIER_TDS_CERTIFICATE_EVIDENCE_REQUIRED",400);
 if(input.maxBaseMinor!=null&&BigInt(input.maxBaseMinor)<=0n)throw fail("SUPPLIER_TDS_CERTIFICATE_CAP_INVALID",400);
 return withTenantTransaction(tenantId,async tx=>{
  const supplier=await sequelize.query<any>(`SELECT id FROM procurement.suppliers WHERE tenant_id=:tenantId AND id=:supplierId`,{replacements:{tenantId,supplierId:input.supplierId},type:QueryTypes.SELECT,transaction:tx});
  if(!supplier.length)throw fail("SUPPLIER_NOT_FOUND",404);
  const rule=await sequelize.query<any>(`SELECT id FROM finance.supplier_tds_rules WHERE tenant_id=:tenantId AND section_code=:section AND enabled=true AND effective_from<=:to AND (effective_to IS NULL OR effective_to>=:from) LIMIT 1`,{replacements:{tenantId,section,from:input.validFrom,to:input.validTo},type:QueryTypes.SELECT,transaction:tx});
  if(!rule.length)throw fail("SUPPLIER_TDS_RULE_REQUIRED_FOR_CERTIFICATE",409);
  const rows=await sequelize.query<any>(`INSERT INTO finance.supplier_tds_certificates(tenant_id,supplier_id,section_code,certificate_number,authorized_rate_basis_points,max_base_minor,valid_from,valid_to,evidence_reference,created_by)
   VALUES(:tenantId,:supplierId,:section,:number,:rate,:cap,:from,:to,:evidence,:userId) RETURNING id,status,certificate_number AS "certificateNumber",section_code AS "sectionCode",valid_from AS "validFrom",valid_to AS "validTo"`,
   {replacements:{tenantId,supplierId:input.supplierId,section,number,rate:input.authorizedRateBasisPoints,cap:input.maxBaseMinor??null,from:input.validFrom,to:input.validTo,evidence:input.evidenceReference.trim(),userId},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`INSERT INTO finance.supplier_tds_certificate_events(tenant_id,certificate_id,actor_user_id,event_type,note) VALUES(:tenantId,:id,:userId,'created','Certificate record created; awaiting independent verification')`,{replacements:{tenantId,id:rows[0].id,userId},transaction:tx});
  return rows[0];
 });
}
export async function verifySupplierTdsCertificate(tenantId:string,userId:string,id:string,note:string){
 if(note.trim().length<5)throw fail("SUPPLIER_TDS_CERTIFICATE_REVIEW_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT * FROM finance.supplier_tds_certificates WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,{replacements:{tenantId,id},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("SUPPLIER_TDS_CERTIFICATE_NOT_FOUND",404);const c=rows[0];
  if(c.created_by===userId)throw fail("SUPPLIER_TDS_CERTIFICATE_MAKER_CANNOT_VERIFY",403);
  if(c.status!=="pending")throw fail("SUPPLIER_TDS_CERTIFICATE_NOT_PENDING");
  await sequelize.query(`SELECT pg_advisory_xact_lock(hashtextextended(:lockKey,0))`,{replacements:{lockKey:tenantId+":"+c.supplier_id+":"+c.section_code},type:QueryTypes.SELECT,transaction:tx});
  const overlaps=await sequelize.query<any>(`SELECT id FROM finance.supplier_tds_certificates WHERE tenant_id=:tenantId AND supplier_id=:supplierId AND section_code=:section AND status='verified' AND daterange(valid_from,valid_to+1,'[)') && daterange(:from::date,:to::date+1,'[)') FOR UPDATE`,
   {replacements:{tenantId,supplierId:c.supplier_id,section:c.section_code,from:c.valid_from,to:c.valid_to},type:QueryTypes.SELECT,transaction:tx});
  if(overlaps.length)throw fail("SUPPLIER_TDS_CERTIFICATE_PERIOD_OVERLAP");
  await sequelize.query(`UPDATE finance.supplier_tds_certificates SET status='verified',verified_by=:userId,verified_at=now(),verification_note=:note,updated_at=now() WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,id,userId,note:note.trim()},transaction:tx});
  await sequelize.query(`INSERT INTO finance.supplier_tds_certificate_events(tenant_id,certificate_id,actor_user_id,event_type,note) VALUES(:tenantId,:id,:userId,'verified',:note)`,{replacements:{tenantId,id,userId,note:note.trim()},transaction:tx});
  return {certificateId:id,status:"verified"};
 });
}
export async function revokeSupplierTdsCertificate(tenantId:string,userId:string,id:string,note:string){
 if(note.trim().length<5)throw fail("SUPPLIER_TDS_CERTIFICATE_REVOCATION_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT status FROM finance.supplier_tds_certificates WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,{replacements:{tenantId,id},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("SUPPLIER_TDS_CERTIFICATE_NOT_FOUND",404);if(rows[0].status!=="verified")throw fail("SUPPLIER_TDS_CERTIFICATE_NOT_VERIFIED");
  await sequelize.query(`UPDATE finance.supplier_tds_certificates SET status='revoked',revoked_by=:userId,revoked_at=now(),revocation_note=:note,updated_at=now() WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,id,userId,note:note.trim()},transaction:tx});
  await sequelize.query(`INSERT INTO finance.supplier_tds_certificate_events(tenant_id,certificate_id,actor_user_id,event_type,note) VALUES(:tenantId,:id,:userId,'revoked',:note)`,{replacements:{tenantId,id,userId,note:note.trim()},transaction:tx});
  return {certificateId:id,status:"revoked"};
 });
}
export async function listSupplierTdsCertificates(tenantId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT c.id,c.supplier_id AS "supplierId",s.name AS "supplierName",c.section_code AS "sectionCode",c.certificate_number AS "certificateNumber",c.authorized_rate_basis_points AS "authorizedRateBasisPoints",c.max_base_minor::text AS "maxBaseMinor",c.valid_from AS "validFrom",c.valid_to AS "validTo",c.status,c.evidence_reference AS "evidenceReference",c.verified_at AS "verifiedAt" FROM finance.supplier_tds_certificates c JOIN procurement.suppliers s ON s.id=c.supplier_id AND s.tenant_id=c.tenant_id WHERE c.tenant_id=:tenantId ORDER BY c.created_at DESC LIMIT 500`,{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx}));
}
