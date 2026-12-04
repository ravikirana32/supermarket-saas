import { createHash } from "node:crypto";
import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";
import { uploadSupplierTdsCertificateDocument } from "../finance/supplier-tds-certificate-service.js";
import { createSupplierForeignTaxProfile, type ForeignTaxInput } from "./supplier-tax-profile-service.js";

function fail(code: string, statusCode = 409): never {
  throw Object.assign(new Error(code), { statusCode });
}

async function supplierContactQuery(tenantId: string, userId: string, transaction: any) {
  return sequelize.query<any>(`SELECT DISTINCT s.id,s.supplier_code,s.legal_name,s.display_name,s.currency_code
    FROM identity.users u
    JOIN procurement.supplier_contacts sc ON lower(trim(sc.email))=lower(trim(u.email))
    JOIN procurement.suppliers s ON s.id=sc.supplier_id AND s.tenant_id=sc.tenant_id
    WHERE u.id=:userId AND u.status='active' AND u.email IS NOT NULL
      AND sc.tenant_id=:tenantId AND s.status='active'
    ORDER BY s.legal_name`,
    { replacements: { tenantId, userId }, type: QueryTypes.SELECT, transaction });
}

export async function getSupplierPortalProfile(tenantId: string, userId: string) {
  return withTenantTransaction(tenantId, async transaction => {
    const suppliers = await supplierContactQuery(tenantId, userId, transaction);
    if (!suppliers.length) fail("SUPPLIER_PORTAL_CONTACT_NOT_LINKED", 403);
    return suppliers;
  });
}

export async function listSupplierPortalPurchaseOrders(tenantId: string, userId: string) {
  return withTenantTransaction(tenantId, async transaction => {
    const suppliers = await supplierContactQuery(tenantId, userId, transaction);
    if (!suppliers.length) fail("SUPPLIER_PORTAL_CONTACT_NOT_LINKED", 403);
    return sequelize.query<any>(`SELECT po.id,po.po_number,po.status,po.order_date,po.expected_delivery_date,
      po.currency_code,po.subtotal::text,po.tax_total::text,po.total::text,
      count(pol.id)::int AS line_count,COALESCE(sum(pol.ordered_quantity),0)::text AS ordered_quantity,
      latest.response AS supplier_response,latest.created_at AS supplier_response_at
      FROM procurement.purchase_orders po
      LEFT JOIN procurement.purchase_order_lines pol ON pol.purchase_order_id=po.id AND pol.tenant_id=po.tenant_id
      LEFT JOIN LATERAL(SELECT r.response,r.created_at FROM procurement.supplier_portal_responses r
        WHERE r.tenant_id=po.tenant_id AND r.purchase_order_id=po.id ORDER BY r.created_at DESC LIMIT 1) latest ON true
      WHERE po.tenant_id=:tenantId AND po.status IN ('approved','submitted','partially_received')
        AND EXISTS (SELECT 1 FROM procurement.supplier_contacts sc JOIN identity.users u
          ON lower(trim(u.email))=lower(trim(sc.email)) WHERE sc.supplier_id=po.supplier_id
          AND sc.tenant_id=po.tenant_id AND u.id=:userId AND u.status='active')
      GROUP BY po.id,latest.response,latest.created_at
      ORDER BY po.created_at DESC,po.id`,
      { replacements: { tenantId, userId }, type: QueryTypes.SELECT, transaction });
  });
}

export async function getSupplierPortalPurchaseOrder(tenantId: string, userId: string, purchaseOrderId: string) {
  return withTenantTransaction(tenantId, async transaction => {
    const headers = await sequelize.query<any>(`SELECT po.id,po.po_number,po.status,po.order_date,po.expected_delivery_date,
      po.currency_code,po.subtotal::text,po.tax_total::text,po.total::text,po.notes,s.supplier_code,s.legal_name
      FROM procurement.purchase_orders po
      JOIN procurement.suppliers s ON s.id=po.supplier_id AND s.tenant_id=po.tenant_id
      WHERE po.id=:purchaseOrderId AND po.tenant_id=:tenantId
        AND po.status IN ('approved','submitted','partially_received')
        AND EXISTS (SELECT 1 FROM procurement.supplier_contacts sc JOIN identity.users u
          ON lower(trim(u.email))=lower(trim(sc.email)) WHERE sc.supplier_id=po.supplier_id
          AND sc.tenant_id=po.tenant_id AND u.id=:userId AND u.status='active')
      LIMIT 1`,
      { replacements: { tenantId, userId, purchaseOrderId }, type: QueryTypes.SELECT, transaction });
    if (!headers.length) fail("SUPPLIER_PORTAL_PURCHASE_ORDER_NOT_FOUND", 404);
    const lines = await sequelize.query<any>(`SELECT id,variant_id,ordered_quantity::text,received_quantity::text,
      unit_price::text,tax_rate::text,line_total::text,status
      FROM procurement.purchase_order_lines
      WHERE tenant_id=:tenantId AND purchase_order_id=:purchaseOrderId
      ORDER BY created_at,id`,
      { replacements: { tenantId, purchaseOrderId }, type: QueryTypes.SELECT, transaction });
    const responses = await sequelize.query<any>(`SELECT id,response,expected_delivery_date,supplier_reference,comments,created_at
      FROM procurement.supplier_portal_responses
      WHERE tenant_id=:tenantId AND purchase_order_id=:purchaseOrderId
      ORDER BY created_at DESC,id DESC`,
      { replacements: { tenantId, purchaseOrderId }, type: QueryTypes.SELECT, transaction });
    const deliveryBookings = await sequelize.query<any>(`SELECT b.id,b.scheduled_start AS "scheduledStart",b.scheduled_end AS "scheduledEnd",b.status,b.reference,b.notes,w.start_time AS "windowStart",w.end_time AS "windowEnd",w.timezone
      FROM procurement.supplier_delivery_bookings b JOIN procurement.supplier_delivery_windows w ON w.id=b.delivery_window_id AND w.tenant_id=b.tenant_id
      WHERE b.tenant_id=:tenantId AND b.purchase_order_id=:purchaseOrderId ORDER BY b.scheduled_start DESC`,
      { replacements: { tenantId, purchaseOrderId }, type: QueryTypes.SELECT, transaction });
    return { ...headers[0], lines, responses, deliveryBookings };
  });
}

export async function respondToSupplierPortalPurchaseOrder(tenantId: string, userId: string, input: {
  purchaseOrderId: string; response: "accepted" | "rejected"; idempotencyKey: string;
  expectedDeliveryDate?: string | null; supplierReference?: string | null; comments?: string | null;
}) {
  const fingerprint = createHash("sha256").update(JSON.stringify({
    purchaseOrderId: input.purchaseOrderId, response: input.response,
    expectedDeliveryDate: input.expectedDeliveryDate ?? null,
    supplierReference: input.supplierReference?.trim() ?? null,
    comments: input.comments?.trim() ?? null
  })).digest("hex");
  return withTenantTransaction(tenantId, async transaction => {
    const orders = await sequelize.query<any>(`SELECT po.id,po.status
      FROM procurement.purchase_orders po
      WHERE po.id=:purchaseOrderId AND po.tenant_id=:tenantId
        AND po.status IN ('approved','submitted','partially_received')
        AND EXISTS (SELECT 1 FROM procurement.supplier_contacts sc JOIN identity.users u
          ON lower(trim(u.email))=lower(trim(sc.email)) WHERE sc.supplier_id=po.supplier_id
          AND sc.tenant_id=po.tenant_id AND u.id=:userId AND u.status='active')
      FOR UPDATE OF po`,
      { replacements: { tenantId, userId, purchaseOrderId: input.purchaseOrderId }, type: QueryTypes.SELECT, transaction });
    if (!orders.length) fail("SUPPLIER_PORTAL_PURCHASE_ORDER_NOT_FOUND", 404);

    const inserted = await sequelize.query<any>(`INSERT INTO procurement.supplier_portal_responses
      (tenant_id,supplier_id,purchase_order_id,responded_by,response,expected_delivery_date,
       supplier_reference,comments,idempotency_key,request_fingerprint)
      SELECT :tenantId,po.supplier_id,po.id,:userId,:response,:expectedDeliveryDate,
        :supplierReference,:comments,:idempotencyKey,:fingerprint
      FROM procurement.purchase_orders po
      WHERE po.id=:purchaseOrderId AND po.tenant_id=:tenantId
      ON CONFLICT(tenant_id,idempotency_key) DO NOTHING
      RETURNING id`,
      { replacements: { tenantId, userId, ...input, expectedDeliveryDate: input.expectedDeliveryDate ?? null,
        supplierReference: input.supplierReference?.trim() ?? null, comments: input.comments?.trim() ?? null,
        fingerprint }, type: QueryTypes.SELECT, transaction });

    const rows = await sequelize.query<any>(`SELECT id,purchase_order_id,response,expected_delivery_date,
      supplier_reference,comments,created_at,request_fingerprint
      FROM procurement.supplier_portal_responses
      WHERE tenant_id=:tenantId AND idempotency_key=:idempotencyKey`,
      { replacements: { tenantId, idempotencyKey: input.idempotencyKey }, type: QueryTypes.SELECT, transaction });
    if (!rows.length) fail("SUPPLIER_PORTAL_RESPONSE_NOT_PERSISTED", 500);
    if (rows[0].request_fingerprint !== fingerprint) fail("IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD", 409);
    const { request_fingerprint: _fingerprint, ...response } = rows[0];
    return { ...response, replayed: inserted.length === 0 };
  });
}

export async function listSupplierPortalTdsCertificates(tenantId:string,userId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const suppliers=await supplierContactQuery(tenantId,userId,tx);if(!suppliers.length)fail("SUPPLIER_PORTAL_CONTACT_NOT_LINKED",403);
  const ids=suppliers.map((s:any)=>s.id);
  return sequelize.query<any>(`SELECT c.id,c.supplier_id AS "supplierId",c.section_code AS "sectionCode",c.certificate_number AS "certificateNumber",c.authorized_rate_basis_points AS "authorizedRateBasisPoints",c.max_base_minor::text AS "maxBaseMinor",c.valid_from AS "validFrom",c.valid_to AS "validTo",c.status,c.evidence_reference AS "evidenceReference",c.document_required AS "documentRequired",c.created_at AS "createdAt",c.verified_at AS "verifiedAt",COALESCE(d.items,'[]'::jsonb) AS documents FROM finance.supplier_tds_certificates c LEFT JOIN LATERAL(SELECT jsonb_agg(jsonb_build_object('id',x.id,'fileName',x.original_filename,'mimeType',x.mime_type,'sizeBytes',x.size_bytes,'status',x.status,'uploadedAt',x.uploaded_at) ORDER BY x.uploaded_at DESC) items FROM finance.supplier_tds_certificate_documents x WHERE x.tenant_id=c.tenant_id AND x.certificate_id=c.id) d ON true WHERE c.tenant_id=:tenantId AND c.supplier_id IN (:supplierIds) ORDER BY c.created_at DESC`,
   {replacements:{tenantId,supplierIds:ids},type:QueryTypes.SELECT,transaction:tx});
 });
}
export async function submitSupplierPortalTdsCertificate(tenantId:string,userId:string,input:{
 supplierId:string;sectionCode:string;certificateNumber:string;authorizedRateBasisPoints:number;maxBaseMinor?:string|null;validFrom:string;validTo:string;evidenceReference:string;idempotencyKey:string;
}){
 const section=input.sectionCode.trim().toUpperCase(),number=input.certificateNumber.trim();
 const fingerprint=createHash("sha256").update(JSON.stringify({supplierId:input.supplierId,section,number,rate:input.authorizedRateBasisPoints,cap:input.maxBaseMinor??null,from:input.validFrom,to:input.validTo,evidence:input.evidenceReference.trim()})).digest("hex");
 if(!/^[A-Z0-9]{2,20}$/.test(section)||!number||input.authorizedRateBasisPoints<0||input.authorizedRateBasisPoints>10000||input.validTo<input.validFrom||input.evidenceReference.trim().length<4)fail("SUPPLIER_TDS_CERTIFICATE_INPUT_INVALID",400);
 if(input.maxBaseMinor!=null&&BigInt(input.maxBaseMinor)<=0n)fail("SUPPLIER_TDS_CERTIFICATE_CAP_INVALID",400);
 return withTenantTransaction(tenantId,async tx=>{
  const suppliers=await supplierContactQuery(tenantId,userId,tx);
  if(!suppliers.some((s:any)=>s.id===input.supplierId))fail("SUPPLIER_PORTAL_SUPPLIER_ACCESS_DENIED",403);
  const prior=await sequelize.query<any>(`SELECT id,status,request_fingerprint AS fingerprint FROM finance.supplier_tds_certificates WHERE tenant_id=:tenantId AND idempotency_key=:key`,
   {replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].fingerprint!==fingerprint)fail("SUPPLIER_TDS_CERTIFICATE_IDEMPOTENCY_CONFLICT");return {certificateId:prior[0].id,status:prior[0].status,replayed:true};}
  const rules=await sequelize.query<any>(`SELECT id FROM finance.supplier_tds_rules WHERE tenant_id=:tenantId AND section_code=:section AND enabled=true AND effective_from<=:to AND (effective_to IS NULL OR effective_to>=:from) LIMIT 1`,
   {replacements:{tenantId,section,from:input.validFrom,to:input.validTo},type:QueryTypes.SELECT,transaction:tx});
  if(!rules.length)fail("SUPPLIER_TDS_RULE_REQUIRED_FOR_CERTIFICATE",409);
  const rows=await sequelize.query<any>(`INSERT INTO finance.supplier_tds_certificates(tenant_id,supplier_id,section_code,certificate_number,authorized_rate_basis_points,max_base_minor,valid_from,valid_to,evidence_reference,created_by,idempotency_key,request_fingerprint,document_required)
   VALUES(:tenantId,:supplierId,:section,:number,:rate,:cap,:from,:to,:evidence,:userId,:key,:fingerprint,true) RETURNING id,status`,
   {replacements:{tenantId,supplierId:input.supplierId,section,number,rate:input.authorizedRateBasisPoints,cap:input.maxBaseMinor??null,from:input.validFrom,to:input.validTo,evidence:input.evidenceReference.trim(),userId,key:input.idempotencyKey,fingerprint},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`INSERT INTO finance.supplier_tds_certificate_events(tenant_id,certificate_id,actor_user_id,event_type,note) VALUES(:tenantId,:id,:userId,'created','Supplier portal certificate submission; awaiting finance verification')`,{replacements:{tenantId,id:rows[0].id,userId},transaction:tx});
  return {certificateId:rows[0].id,status:rows[0].status,replayed:false};
 });
}

export async function uploadSupplierPortalTdsCertificateDocument(tenantId:string,userId:string,certificateId:string,content:Buffer,fileName:string,mimeType:string){return uploadSupplierTdsCertificateDocument(tenantId,userId,certificateId,content,fileName,mimeType,true);}
