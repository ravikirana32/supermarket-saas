import {createCipheriv,createDecipheriv,createHash,randomBytes} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
const fail=(message:string,statusCode=409)=>Object.assign(new Error(message),{statusCode});

function tdsDocumentKey(){const encoded=(process.env.SUPPLIER_TDS_DOCUMENT_ENCRYPTION_KEY??"").trim();if(!encoded)throw fail("SUPPLIER_TDS_DOCUMENT_ENCRYPTION_KEY_NOT_CONFIGURED",503);const key=Buffer.from(encoded,"base64");if(key.length!==32||key.toString("base64")!==encoded)throw fail("SUPPLIER_TDS_DOCUMENT_ENCRYPTION_KEY_MUST_BE_BASE64_32_BYTES",503);return key;}
function validateTdsDocument(content:Buffer,fileName:string,mimeType:string){
 if(!Buffer.isBuffer(content)||content.length<8||content.length>2*1024*1024)throw fail("SUPPLIER_TDS_DOCUMENT_SIZE_INVALID",400);
 const mime=mimeType.toLowerCase().split(";")[0].trim(),name=fileName.split(/[\\/]/).pop()!.replace(/[^A-Za-z0-9._ -]/g,"_").trim().slice(0,120);
 const valid=(mime==="application/pdf"&&content.subarray(0,5).toString("ascii")==="%PDF-"&&name.toLowerCase().endsWith(".pdf"))
  ||(mime==="image/png"&&content.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&name.toLowerCase().endsWith(".png"))
  ||(mime==="image/jpeg"&&content[0]===0xff&&content[1]===0xd8&&content[2]===0xff&&/\.jpe?g$/i.test(name));
 if(!valid)throw fail("SUPPLIER_TDS_DOCUMENT_TYPE_OR_SIGNATURE_INVALID",400);
 return {mime,name};
}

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
  if(c.document_required){
   const accepted=await sequelize.query<any>("SELECT id FROM finance.supplier_tds_certificate_documents WHERE tenant_id=:tenantId AND certificate_id=:id AND status='accepted' LIMIT 1",{replacements:{tenantId,id},type:QueryTypes.SELECT,transaction:tx});
   if(!accepted.length)throw fail("SUPPLIER_TDS_ACCEPTED_DOCUMENT_REQUIRED",409);
  }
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

export async function uploadSupplierTdsCertificateDocument(tenantId:string,userId:string,certificateId:string,content:Buffer,fileName:string,mimeType:string,portalUser=false){
 const file=validateTdsDocument(content,fileName,mimeType),key=tdsDocumentKey(),iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key,iv);
 cipher.setAAD(Buffer.from("supplier-tds-certificate-document:v1:"+tenantId+":"+certificateId));
 const encrypted=Buffer.concat([cipher.update(content),cipher.final()]),tag=cipher.getAuthTag(),sha256=createHash("sha256").update(content).digest("hex");
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>("SELECT id,supplier_id AS \"supplierId\",status FROM finance.supplier_tds_certificates WHERE tenant_id=:tenantId AND id=:certificateId FOR UPDATE",{replacements:{tenantId,certificateId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("SUPPLIER_TDS_CERTIFICATE_NOT_FOUND",404);
  if(rows[0].status!=="pending")throw fail("SUPPLIER_TDS_DOCUMENT_UPLOAD_CERTIFICATE_NOT_PENDING",409);
  if(portalUser){
   const access=await sequelize.query<any>("SELECT 1 FROM procurement.supplier_contacts sc JOIN identity.users u ON lower(trim(u.email))=lower(trim(sc.email)) WHERE sc.tenant_id=:tenantId AND sc.supplier_id=:supplierId AND u.id=:userId AND u.status='active' LIMIT 1",{replacements:{tenantId,supplierId:rows[0].supplierId,userId},type:QueryTypes.SELECT,transaction:tx});
   if(!access.length)throw fail("SUPPLIER_PORTAL_SUPPLIER_ACCESS_DENIED",403);
  }
  const prior=await sequelize.query<any>("SELECT id,original_filename AS \"fileName\",mime_type AS \"mimeType\",size_bytes AS \"sizeBytes\",sha256,status,uploaded_at AS \"uploadedAt\" FROM finance.supplier_tds_certificate_documents WHERE tenant_id=:tenantId AND certificate_id=:certificateId AND sha256=:sha256",{replacements:{tenantId,certificateId,sha256},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length)return {...prior[0],replayed:true};
  const inserted=await sequelize.query<any>("INSERT INTO finance.supplier_tds_certificate_documents(tenant_id,certificate_id,supplier_id,original_filename,mime_type,size_bytes,sha256,encrypted_content,content_iv,content_auth_tag,uploaded_by) VALUES(:tenantId,:certificateId,:supplierId,:fileName,:mime,:size,:sha256,:content,:iv,:tag,:userId) RETURNING id,certificate_id AS \"certificateId\",original_filename AS \"fileName\",mime_type AS \"mimeType\",size_bytes AS \"sizeBytes\",sha256,status,uploaded_at AS \"uploadedAt\"",
   {replacements:{tenantId,certificateId,supplierId:rows[0].supplierId,fileName:file.name,mime:file.mime,size:content.length,sha256,content:encrypted,iv,tag,userId},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query("INSERT INTO finance.supplier_tds_certificate_document_events(tenant_id,certificate_id,document_id,actor_user_id,event_type,metadata) VALUES(:tenantId,:certificateId,:documentId,:userId,'uploaded',CAST(:metadata AS jsonb))",{replacements:{tenantId,certificateId,documentId:inserted[0].id,userId,metadata:JSON.stringify({fileName:file.name,mimeType:file.mime,sizeBytes:content.length,sha256})},transaction:tx});
  return {...inserted[0],replayed:false};
 });
}
export async function listSupplierTdsCertificateDocuments(tenantId:string,certificateId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>("SELECT id,certificate_id AS \"certificateId\",original_filename AS \"fileName\",mime_type AS \"mimeType\",size_bytes AS \"sizeBytes\",sha256,status,uploaded_at AS \"uploadedAt\",reviewed_at AS \"reviewedAt\",review_note AS \"reviewNote\" FROM finance.supplier_tds_certificate_documents WHERE tenant_id=:tenantId AND certificate_id=:certificateId ORDER BY uploaded_at DESC",{replacements:{tenantId,certificateId},type:QueryTypes.SELECT,transaction:tx}));
}
export async function reviewSupplierTdsCertificateDocument(tenantId:string,userId:string,documentId:string,input:{decision:"accepted"|"rejected";note:string}){
 if(input.note.trim().length<5)throw fail("SUPPLIER_TDS_DOCUMENT_REVIEW_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>("SELECT id,certificate_id AS \"certificateId\",uploaded_by AS \"uploadedBy\",status FROM finance.supplier_tds_certificate_documents WHERE tenant_id=:tenantId AND id=:documentId FOR UPDATE",{replacements:{tenantId,documentId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("SUPPLIER_TDS_DOCUMENT_NOT_FOUND",404);
  if(rows[0].uploadedBy===userId)throw fail("SUPPLIER_TDS_DOCUMENT_MAKER_CANNOT_REVIEW",403);
  if(rows[0].status!=="pending_review")throw fail("SUPPLIER_TDS_DOCUMENT_ALREADY_REVIEWED",409);
  const updated=await sequelize.query<any>("UPDATE finance.supplier_tds_certificate_documents SET status=:decision,reviewed_by=:userId,reviewed_at=now(),review_note=:note WHERE tenant_id=:tenantId AND id=:documentId RETURNING id,status,reviewed_at AS \"reviewedAt\"",{replacements:{tenantId,documentId,userId,decision:input.decision,note:input.note.trim()},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query("INSERT INTO finance.supplier_tds_certificate_document_events(tenant_id,certificate_id,document_id,actor_user_id,event_type,metadata) VALUES(:tenantId,:certificateId,:documentId,:userId,:event,CAST(:metadata AS jsonb))",{replacements:{tenantId,certificateId:rows[0].certificateId,documentId,userId,event:input.decision,metadata:JSON.stringify({note:input.note.trim()})},transaction:tx});
  return updated[0];
 });
}
export async function getSupplierTdsCertificateDocument(tenantId:string,documentId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>("SELECT id,certificate_id AS \"certificateId\",original_filename AS \"fileName\",mime_type AS \"mimeType\",encrypted_content AS content,content_iv AS iv,content_auth_tag AS tag FROM finance.supplier_tds_certificate_documents WHERE tenant_id=:tenantId AND id=:documentId",{replacements:{tenantId,documentId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("SUPPLIER_TDS_DOCUMENT_NOT_FOUND",404);
  const key=tdsDocumentKey(),decipher=createDecipheriv("aes-256-gcm",key,rows[0].iv);
  decipher.setAAD(Buffer.from("supplier-tds-certificate-document:v1:"+tenantId+":"+rows[0].certificateId));decipher.setAuthTag(rows[0].tag);
  return {fileName:rows[0].fileName,mimeType:rows[0].mimeType,content:Buffer.concat([decipher.update(rows[0].content),decipher.final()])};
 });
}
