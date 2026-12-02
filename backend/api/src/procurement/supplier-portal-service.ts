import { createHash } from "node:crypto";
import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";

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
