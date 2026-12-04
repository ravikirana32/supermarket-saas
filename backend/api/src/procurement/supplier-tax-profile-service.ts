import {createCipheriv,createHmac,randomBytes} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode});};
type Entity="individual"|"company"|"huf"|"firm"|"association_of_persons"|"trust"|"body_of_individuals"|"local_authority"|"artificial_juridical_person"|"government";
const holderType:Record<string,Entity>={P:"individual",C:"company",H:"huf",F:"firm",A:"association_of_persons",T:"trust",B:"body_of_individuals",L:"local_authority",J:"artificial_juridical_person",G:"government"};
function encryptionKey(){const encoded=(process.env.SUPPLIER_TAX_ID_ENCRYPTION_KEY??"").trim();if(!encoded)throw fail("SUPPLIER_TAX_ID_ENCRYPTION_KEY_NOT_CONFIGURED",503);const key=Buffer.from(encoded,"base64");if(key.length!==32||key.toString("base64")!==encoded)throw fail("SUPPLIER_TAX_ID_ENCRYPTION_KEY_MUST_BE_BASE64_32_BYTES",503);return key;}
function encryptPan(pan:string){const key=encryptionKey(),iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key,iv);cipher.setAAD(Buffer.from("supplier-pan:v1"));const ciphertext=Buffer.concat([cipher.update(pan,"utf8"),cipher.final()]);const tag=cipher.getAuthTag();const hmac=createHmac("sha256",key).update(pan).digest("hex");return {ciphertext,iv,tag,hmac,masked:pan.slice(0,5)+"****"+pan.slice(-1)};}
export async function createSupplierTaxProfile(tenantId:string,userId:string,supplierId:string,input:{panNumber:string;legalEntityType:Entity}){
 const pan=input.panNumber.trim().toUpperCase();if(!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan))throw fail("SUPPLIER_PAN_FORMAT_INVALID",400);
 const expected=holderType[pan[3]];if(!expected)throw fail("SUPPLIER_PAN_HOLDER_TYPE_UNSUPPORTED",400);if(expected!==input.legalEntityType)throw fail("SUPPLIER_PAN_ENTITY_TYPE_MISMATCH",400);
 const encrypted=encryptPan(pan);
 return withTenantTransaction(tenantId,async tx=>{
  const suppliers=await sequelize.query<any>("SELECT id FROM procurement.suppliers WHERE tenant_id=:tenantId AND id=:supplierId FOR UPDATE",{replacements:{tenantId,supplierId},type:QueryTypes.SELECT,transaction:tx});
  if(!suppliers.length)throw fail("SUPPLIER_NOT_FOUND",404);
  const existing=await sequelize.query<any>("SELECT id,pan_hmac,status,pan_masked AS \\"panMasked\\",legal_entity_type AS \\"legalEntityType\\" FROM procurement.supplier_tax_profiles WHERE tenant_id=:tenantId AND supplier_id=:supplierId FOR UPDATE",{replacements:{tenantId,supplierId},type:QueryTypes.SELECT,transaction:tx});
  if(existing.length&&existing[0].pan_hmac===encrypted.hmac&&existing[0].legalEntityType===input.legalEntityType)return {...existing[0],replayed:true};
  const rows=await sequelize.query<any>(\`INSERT INTO procurement.supplier_tax_profiles(tenant_id,supplier_id,pan_ciphertext,pan_iv,pan_auth_tag,pan_hmac,pan_masked,legal_entity_type,pan_holder_type,tax_residency,status,submitted_by,submitted_at,reviewed_by,reviewed_at,review_note,verification_evidence_reference)
   VALUES(:tenantId,:supplierId,:ciphertext,:iv,:tag,:hmac,:masked,:entity,:holder,'india_resident','pending_review',:userId,now(),NULL,NULL,NULL,NULL)
   ON CONFLICT(tenant_id,supplier_id) DO UPDATE SET pan_ciphertext=EXCLUDED.pan_ciphertext,pan_iv=EXCLUDED.pan_iv,pan_auth_tag=EXCLUDED.pan_auth_tag,pan_hmac=EXCLUDED.pan_hmac,pan_masked=EXCLUDED.pan_masked,legal_entity_type=EXCLUDED.legal_entity_type,pan_holder_type=EXCLUDED.pan_holder_type,status='pending_review',submitted_by=EXCLUDED.submitted_by,submitted_at=now(),reviewed_by=NULL,reviewed_at=NULL,review_note=NULL,verification_evidence_reference=NULL,updated_at=now()
   RETURNING id,pan_masked AS "panMasked",legal_entity_type AS "legalEntityType",pan_holder_type AS "panHolderType",tax_residency AS "taxResidency",status,submitted_at AS "submittedAt"\`,
   {replacements:{tenantId,supplierId,ciphertext:encrypted.ciphertext,iv:encrypted.iv,tag:encrypted.tag,hmac:encrypted.hmac,masked:encrypted.masked,entity:input.legalEntityType,holder:pan[3],userId},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query("INSERT INTO procurement.supplier_tax_profile_events(tenant_id,supplier_id,profile_id,actor_user_id,event_type,metadata) VALUES(:tenantId,:supplierId,:profileId,:userId,:event,CAST(:metadata AS jsonb))",
   {replacements:{tenantId,supplierId,profileId:rows[0].id,userId,event:existing.length?"resubmitted":"submitted",metadata:JSON.stringify({panMasked:encrypted.masked,legalEntityType:input.legalEntityType,panHolderType:pan[3]})},transaction:tx});
  return {...rows[0],replayed:false};
 });
}
export async function listSupplierTaxProfiles(tenantId:string,supplierId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(\`SELECT id,supplier_id AS "supplierId",pan_masked AS "panMasked",legal_entity_type AS "legalEntityType",pan_holder_type AS "panHolderType",tax_residency AS "taxResidency",status,submitted_at AS "submittedAt",reviewed_at AS "reviewedAt",reviewed_by AS "reviewedBy",review_note AS "reviewNote",verification_evidence_reference AS "verificationEvidenceReference"
 FROM procurement.supplier_tax_profiles WHERE tenant_id=:tenantId AND supplier_id=:supplierId\`,{replacements:{tenantId,supplierId},type:QueryTypes.SELECT,transaction:tx}));
}
export async function reviewSupplierTaxProfile(tenantId:string,userId:string,profileId:string,input:{decision:"accepted"|"rejected";evidenceReference:string;note:string}){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(\`SELECT id,supplier_id AS "supplierId",submitted_by AS "submittedBy",status FROM procurement.supplier_tax_profiles WHERE tenant_id=:tenantId AND id=:profileId FOR UPDATE\`,
   {replacements:{tenantId,profileId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("SUPPLIER_TAX_PROFILE_NOT_FOUND",404);const profile=rows[0];
  if(profile.submittedBy===userId)throw fail("SUPPLIER_TAX_PROFILE_MAKER_CANNOT_REVIEW",403);
  if(profile.status!=="pending_review")throw fail("SUPPLIER_TAX_PROFILE_ALREADY_REVIEWED",409);
  const updated=await sequelize.query<any>(\`UPDATE procurement.supplier_tax_profiles SET status=:decision,reviewed_by=:userId,reviewed_at=now(),review_note=:note,verification_evidence_reference=:evidence,updated_at=now()
   WHERE tenant_id=:tenantId AND id=:profileId RETURNING id,status,reviewed_at AS "reviewedAt",reviewed_by AS "reviewedBy",pan_masked AS "panMasked"\`,
   {replacements:{tenantId,profileId,userId,decision:input.decision,note:input.note.trim(),evidence:input.evidenceReference.trim()},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query("INSERT INTO procurement.supplier_tax_profile_events(tenant_id,supplier_id,profile_id,actor_user_id,event_type,metadata) VALUES(:tenantId,:supplierId,:profileId,:userId,:event,CAST(:metadata AS jsonb))",
   {replacements:{tenantId,supplierId:profile.supplierId,profileId,userId,event:input.decision,metadata:JSON.stringify({evidenceReference:input.evidenceReference.trim(),note:input.note.trim()})},transaction:tx});
  return {...updated[0],replayed:false,verificationMethod:"manual_finance_review"};
 });
}

export type ForeignTaxInput={countryCode:string;taxIdentificationNumber:string;legalEntityType:Entity;taxFormType:"w8_ben"|"w8_ben_e"|"residency_certificate"|"other";treatyReliefClaimed:boolean;treatyArticle?:string|null;validFrom:string;validTo:string;evidenceReference:string};
function encryptForeignTin(countryCode:string,tin:string){
 const key=encryptionKey(),iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key,iv);
 cipher.setAAD(Buffer.from("supplier-foreign-tin:v1:"+countryCode));
 const ciphertext=Buffer.concat([cipher.update(tin,"utf8"),cipher.final()]),tag=cipher.getAuthTag();
 const hmac=createHmac("sha256",key).update(countryCode+":"+tin).digest("hex");
 const masked=tin.length<=4?"*".repeat(tin.length):tin.slice(0,2)+"*".repeat(Math.min(12,tin.length-4))+tin.slice(-2);
 return {ciphertext,iv,tag,hmac,masked};
}
export async function createSupplierForeignTaxProfile(tenantId:string,userId:string,supplierId:string,input:ForeignTaxInput){
 const country=input.countryCode.trim().toUpperCase(),tin=input.taxIdentificationNumber.trim().toUpperCase().replace(/\\s+/g,"");
 if(!/^[A-Z]{2}$/.test(country)||country==="IN")throw fail("SUPPLIER_FOREIGN_TAX_COUNTRY_INVALID",400);
 if(!/^[A-Z0-9][A-Z0-9./-]{1,39}$/.test(tin))throw fail("SUPPLIER_FOREIGN_TIN_FORMAT_INVALID",400);
 if(input.validTo<input.validFrom||input.evidenceReference.trim().length<4)throw fail("SUPPLIER_FOREIGN_TAX_EVIDENCE_AND_VALIDITY_REQUIRED",400);
 if(input.treatyReliefClaimed&&(!input.treatyArticle?.trim()||input.treatyArticle.trim().length>120))throw fail("SUPPLIER_TREATY_ARTICLE_REQUIRED",400);
 const encrypted=encryptForeignTin(country,tin);
 return withTenantTransaction(tenantId,async tx=>{
  const supplier=await sequelize.query<any>("SELECT id FROM procurement.suppliers WHERE tenant_id=:tenantId AND id=:supplierId FOR UPDATE",{replacements:{tenantId,supplierId},type:QueryTypes.SELECT,transaction:tx});
  if(!supplier.length)throw fail("SUPPLIER_NOT_FOUND",404);
  const prior=await sequelize.query<any>("SELECT id,tin_hmac,status,legal_entity_type AS \"legalEntityType\",tax_form_type AS \"taxFormType\",treaty_relief_claimed AS \"treatyReliefClaimed\",treaty_article AS \"treatyArticle\",valid_from AS \"validFrom\",valid_to AS \"validTo\",evidence_reference AS \"evidenceReference\" FROM procurement.supplier_foreign_tax_profiles WHERE tenant_id=:tenantId AND supplier_id=:supplierId AND country_code=:country FOR UPDATE",{replacements:{tenantId,supplierId,country},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length&&prior[0].tin_hmac===encrypted.hmac&&prior[0].legalEntityType===input.legalEntityType&&prior[0].taxFormType===input.taxFormType&&Boolean(prior[0].treatyReliefClaimed)===input.treatyReliefClaimed&&String(prior[0].treatyArticle??"")===String(input.treatyArticle??"")&&String(prior[0].validFrom).slice(0,10)===input.validFrom&&String(prior[0].validTo).slice(0,10)===input.validTo&&prior[0].evidenceReference===input.evidenceReference.trim())return {id:prior[0].id,countryCode:country,status:prior[0].status,replayed:true};
  const rows=await sequelize.query<any>("INSERT INTO procurement.supplier_foreign_tax_profiles(tenant_id,supplier_id,country_code,tin_ciphertext,tin_iv,tin_auth_tag,tin_hmac,tin_masked,legal_entity_type,tax_form_type,treaty_relief_claimed,treaty_article,valid_from,valid_to,evidence_reference,status,submitted_by,submitted_at) VALUES(:tenantId,:supplierId,:country,:ciphertext,:iv,:tag,:hmac,:masked,:entity,:form,:treaty,:article,:from,:to,:evidence,'pending_review',:userId,now()) ON CONFLICT(tenant_id,supplier_id,country_code) DO UPDATE SET tin_ciphertext=EXCLUDED.tin_ciphertext,tin_iv=EXCLUDED.tin_iv,tin_auth_tag=EXCLUDED.tin_auth_tag,tin_hmac=EXCLUDED.tin_hmac,tin_masked=EXCLUDED.tin_masked,legal_entity_type=EXCLUDED.legal_entity_type,tax_form_type=EXCLUDED.tax_form_type,treaty_relief_claimed=EXCLUDED.treaty_relief_claimed,treaty_article=EXCLUDED.treaty_article,valid_from=EXCLUDED.valid_from,valid_to=EXCLUDED.valid_to,evidence_reference=EXCLUDED.evidence_reference,status='pending_review',submitted_by=EXCLUDED.submitted_by,submitted_at=now(),reviewed_by=NULL,reviewed_at=NULL,review_note=NULL,updated_at=now() RETURNING id,country_code AS \"countryCode\",tin_masked AS \"tinMasked\",legal_entity_type AS \"legalEntityType\",tax_form_type AS \"taxFormType\",treaty_relief_claimed AS \"treatyReliefClaimed\",treaty_article AS \"treatyArticle\",valid_from AS \"validFrom\",valid_to AS \"validTo\",evidence_reference AS \"evidenceReference\",status",
   {replacements:{tenantId,supplierId,country,ciphertext:encrypted.ciphertext,iv:encrypted.iv,tag:encrypted.tag,hmac:encrypted.hmac,masked:encrypted.masked,entity:input.legalEntityType,form:input.taxFormType,treaty:input.treatyReliefClaimed,article:input.treatyArticle?.trim()??null,from:input.validFrom,to:input.validTo,evidence:input.evidenceReference.trim(),userId},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query("INSERT INTO procurement.supplier_foreign_tax_profile_events(tenant_id,supplier_id,profile_id,actor_user_id,event_type,metadata) VALUES(:tenantId,:supplierId,:profileId,:userId,:event,CAST(:metadata AS jsonb))",{replacements:{tenantId,supplierId,profileId:rows[0].id,userId,event:prior.length?"resubmitted":"submitted",metadata:JSON.stringify({countryCode:country,tinMasked:encrypted.masked,taxFormType:input.taxFormType,treatyReliefClaimed:input.treatyReliefClaimed,validFrom:input.validFrom,validTo:input.validTo})},transaction:tx});
  return {...rows[0],replayed:false,withholdingTreatment:"domestic_default_until_treaty_rules_are_separately_approved"};
 });
}
export async function listSupplierForeignTaxProfiles(tenantId:string,supplierId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>("SELECT id,supplier_id AS \"supplierId\",country_code AS \"countryCode\",tin_masked AS \"tinMasked\",legal_entity_type AS \"legalEntityType\",tax_form_type AS \"taxFormType\",treaty_relief_claimed AS \"treatyReliefClaimed\",treaty_article AS \"treatyArticle\",valid_from AS \"validFrom\",valid_to AS \"validTo\",evidence_reference AS \"evidenceReference\",status,submitted_at AS \"submittedAt\",reviewed_at AS \"reviewedAt\",review_note AS \"reviewNote\" FROM procurement.supplier_foreign_tax_profiles WHERE tenant_id=:tenantId AND supplier_id=:supplierId ORDER BY country_code",{replacements:{tenantId,supplierId},type:QueryTypes.SELECT,transaction:tx}));
}
export async function reviewSupplierForeignTaxProfile(tenantId:string,userId:string,profileId:string,input:{decision:"accepted"|"rejected";note:string}){
 if(input.note.trim().length<5)throw fail("SUPPLIER_FOREIGN_TAX_REVIEW_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>("SELECT id,supplier_id AS \"supplierId\",submitted_by AS \"submittedBy\",status,country_code AS \"countryCode\",tin_masked AS \"tinMasked\" FROM procurement.supplier_foreign_tax_profiles WHERE tenant_id=:tenantId AND id=:profileId FOR UPDATE",{replacements:{tenantId,profileId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("SUPPLIER_FOREIGN_TAX_PROFILE_NOT_FOUND",404);
  if(rows[0].submittedBy===userId)throw fail("SUPPLIER_FOREIGN_TAX_MAKER_CANNOT_REVIEW",403);
  if(rows[0].status!=="pending_review")throw fail("SUPPLIER_FOREIGN_TAX_PROFILE_ALREADY_REVIEWED",409);
  const updated=await sequelize.query<any>("UPDATE procurement.supplier_foreign_tax_profiles SET status=:decision,reviewed_by=:userId,reviewed_at=now(),review_note=:note,updated_at=now() WHERE tenant_id=:tenantId AND id=:profileId RETURNING id,status,reviewed_at AS \"reviewedAt\",country_code AS \"countryCode\",tin_masked AS \"tinMasked\"",{replacements:{tenantId,profileId,userId,decision:input.decision,note:input.note.trim()},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query("INSERT INTO procurement.supplier_foreign_tax_profile_events(tenant_id,supplier_id,profile_id,actor_user_id,event_type,metadata) VALUES(:tenantId,:supplierId,:profileId,:userId,:event,CAST(:metadata AS jsonb))",{replacements:{tenantId,supplierId:rows[0].supplierId,profileId,userId,event:input.decision,metadata:JSON.stringify({countryCode:rows[0].countryCode,tinMasked:rows[0].tinMasked,note:input.note.trim()})},transaction:tx});
  return updated[0];
 });
}
