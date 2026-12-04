import { QueryTypes, Transaction } from "sequelize";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";

async function auditTaxMutation(transaction: Transaction, tenantId: string, eventType: string, entityId: string, actorUserId?: string, metadata: Record<string, unknown> = {}) {
  await sequelize.query(`INSERT INTO platform.audit_events(actor_user_id,tenant_id,event_type,entity_type,entity_id,metadata) VALUES(:actorUserId,:tenantId,:eventType,'tax_configuration',:entityId,CAST(:metadata AS jsonb))`, { replacements: { actorUserId: actorUserId ?? null,tenantId,eventType,entityId,metadata: JSON.stringify(metadata) }, transaction });
}

export interface PriceListInput {
  code: string; name: string; channel: "pos" | "ecommerce" | "marketplace" | "all";
  storeId?: string | null; currencyCode?: string; validFrom: string; validTo?: string | null;
}
export async function createPriceList(tenantId: string, input: PriceListInput, actorUserId?: string) {
  return withTenantTransaction(tenantId, async transaction => {
    const rows = await sequelize.query<{ id: string; code: string; name: string }>(
      `INSERT INTO pricing.price_lists
        (tenant_id, code, name, channel, store_id, currency_code, valid_from, valid_to, status, created_by)
       VALUES (:tenantId, :code, :name, :channel, :storeId, :currencyCode, :validFrom, :validTo, 'draft', :actorUserId)
       RETURNING id, code, name`,
      { replacements: { tenantId, ...input, storeId: input.storeId ?? null,
        currencyCode: input.currencyCode ?? "INR", validTo: input.validTo ?? null, actorUserId: actorUserId ?? null },
        type: QueryTypes.SELECT, transaction }
    );
    await sequelize.query(`INSERT INTO platform.audit_events(tenant_id,actor_user_id,event_type,entity_type,entity_id,metadata) VALUES(:tenantId,:actor,'pricing.price_list.created','price_list',:id,CAST(:metadata AS jsonb))`,{replacements:{tenantId,actor:actorUserId??null,id:rows[0].id,metadata:JSON.stringify({code:input.code,channel:input.channel,storeId:input.storeId??null})},transaction});
    return rows[0];
  });
}

export async function upsertPriceListItem(tenantId: string, input: {
  priceListId: string; variantId: string; mrpMinor: string; sellingPriceMinor: string;
  purchaseCostMinor?: string | null; isTaxInclusive: boolean; actorUserId?: string;
}) {
  return withTenantTransaction(tenantId, async transaction => {
    if(input.actorUserId) await sequelize.query("SELECT set_config('app.actor_user_id',:actor,true)",{replacements:{actor:input.actorUserId},transaction});
    const rows = await sequelize.query<{ id: string; variant_id: string; selling_price_minor: string }>(
      `INSERT INTO pricing.price_list_items
        (tenant_id, price_list_id, variant_id, mrp_minor, selling_price_minor, purchase_cost_minor, is_tax_inclusive)
       SELECT :tenantId, pl.id, v.id, :mrpMinor, :sellingPriceMinor, :purchaseCostMinor, :isTaxInclusive
         FROM pricing.price_lists pl
         JOIN catalogue.product_variants v ON v.id = :variantId AND v.tenant_id = :tenantId
        WHERE pl.id = :priceListId AND pl.tenant_id = :tenantId AND pl.status IN ('draft','active') AND pl.archived_at IS NULL
       ON CONFLICT (price_list_id, variant_id) DO UPDATE SET
         mrp_minor = EXCLUDED.mrp_minor,
         selling_price_minor = EXCLUDED.selling_price_minor,
         purchase_cost_minor = EXCLUDED.purchase_cost_minor,
         is_tax_inclusive = EXCLUDED.is_tax_inclusive,
         updated_at = now()
       RETURNING id, variant_id, selling_price_minor`,
      { replacements: { tenantId, ...input, purchaseCostMinor: input.purchaseCostMinor ?? null },
        type: QueryTypes.SELECT, transaction }
    );
    if (!rows.length) throw Object.assign(new Error("PRICE_LIST_OR_VARIANT_NOT_FOUND"), { statusCode: 404 });
    return rows[0];
  });
}

export async function activatePriceList(tenantId: string, priceListId: string, actorUserId?: string) {
  return withTenantTransaction(tenantId, async transaction => {
    const rows = await sequelize.query<{ id: string; status: string }>(
      `UPDATE pricing.price_lists pl
          SET status = 'active', updated_at = now()
        WHERE pl.id = :priceListId AND pl.tenant_id = :tenantId
          AND (pl.valid_to IS NULL OR pl.valid_to >= CURRENT_DATE)
          AND EXISTS (SELECT 1 FROM pricing.price_list_items i WHERE i.price_list_id = pl.id)
       RETURNING pl.id, pl.status`,
      { replacements: { tenantId, priceListId }, type: QueryTypes.SELECT, transaction }
    );
    if (!rows.length) throw Object.assign(new Error("PRICE_LIST_NOT_ACTIVATABLE"), { statusCode: 409 });
    await sequelize.query(`INSERT INTO platform.audit_events(tenant_id,actor_user_id,event_type,entity_type,entity_id,metadata) VALUES(:tenantId,:actor,'pricing.price_list.activated','price_list',:id,'{}'::jsonb)`,{replacements:{tenantId,actor:actorUserId??null,id:rows[0].id},transaction});
    return rows[0];
  });
}

export async function createTaxCode(tenantId: string, input: {
  code: string; description: string; hsnSacCode?: string | null; supplyType: "goods" | "services";
  taxTreatment?: "taxable" | "nil_rated" | "exempt" | "non_gst"; reverseCharge?: boolean;
}, actorUserId?: string) {
  return withTenantTransaction(tenantId, async transaction => {
    const rows = await sequelize.query<{ id: string; code: string }>(
      `INSERT INTO pricing.tax_codes (tenant_id, code, description, hsn_sac_code, supply_type, tax_treatment, reverse_charge)
       VALUES (:tenantId, :code, :description, :hsnSacCode, :supplyType, :taxTreatment, :reverseCharge)
       RETURNING id, code`,
      { replacements: { tenantId, ...input, hsnSacCode: input.hsnSacCode ?? null, taxTreatment: input.taxTreatment ?? "taxable", reverseCharge: input.reverseCharge ?? false },
        type: QueryTypes.SELECT, transaction }
    );
    await auditTaxMutation(transaction,tenantId,"tax_code.created",rows[0].id,actorUserId,{code:input.code,taxTreatment:input.taxTreatment ?? "taxable"});
    return rows[0];
  });
}

export async function addTaxRate(tenantId: string, input: {
  taxCodeId: string; stateCode: string; cgstBps: number; sgstBps: number;
  igstBps: number; cessBps?: number; effectiveFrom: string; effectiveTo?: string | null; rateLabel?: string | null;
}, actorUserId?: string) {
  return withTenantTransaction(tenantId, async transaction => {
    const rows = await sequelize.query<{ id: string; tax_code_id: string }>(
      `INSERT INTO pricing.tax_rates
        (tenant_id, tax_code_id, state_code, cgst_bps, sgst_bps, igst_bps, cess_bps, effective_from, effective_to, rate_label)
       SELECT :tenantId, tc.id, pricing.normalize_gst_state_code(:stateCode), :cgstBps, :sgstBps, :igstBps, :cessBps, :effectiveFrom, :effectiveTo, :rateLabel
         FROM pricing.tax_codes tc WHERE tc.id = :taxCodeId AND tc.tenant_id = :tenantId AND tc.is_active=true AND tc.is_archived=false
       RETURNING id, tax_code_id`,
      { replacements: { tenantId, ...input, cessBps: input.cessBps ?? 0, effectiveTo: input.effectiveTo ?? null, rateLabel: input.rateLabel ?? null },
        type: QueryTypes.SELECT, transaction }
    );
    if (!rows.length) throw Object.assign(new Error("TAX_CODE_NOT_FOUND"), { statusCode: 404 });
    await auditTaxMutation(transaction,tenantId,"tax_rate.created",rows[0].id,actorUserId,{taxCodeId:input.taxCodeId,stateCode:input.stateCode,effectiveFrom:input.effectiveFrom,effectiveTo:input.effectiveTo ?? null});
    return rows[0];
  });
}

export async function quotePrice(tenantId: string, input: {
  variantId: string; quantity: string; channel: "pos" | "ecommerce" | "marketplace";
  storeId?: string | null; stateCode: string; supplyInterstate?: boolean; asOf?: string;
}) {
  return withTenantTransaction(tenantId, async transaction => {
    if (!input.storeId) throw Object.assign(new Error("STORE_REQUIRED_FOR_SERVER_TAX_JURISDICTION"), { statusCode: 400 });
    const jurisdiction = await sequelize.query<{ origin_state: string; destination_state: string }>(
      `SELECT pricing.normalize_gst_state_code(a.state_code) AS origin_state, pricing.normalize_gst_state_code(:destinationState) AS destination_state FROM store.store_addresses a JOIN store.stores s ON s.id=a.store_id AND s.tenant_id=a.tenant_id
        WHERE a.tenant_id=:tenantId AND a.store_id=:storeId AND a.address_type='registered' AND s.status='active'
        ORDER BY a.created_at LIMIT 1`,
      { replacements: { tenantId, storeId: input.storeId, destinationState: input.stateCode }, type: QueryTypes.SELECT, transaction }
    );
    if (!jurisdiction.length) throw Object.assign(new Error("STORE_REGISTERED_STATE_NOT_CONFIGURED"), { statusCode: 409 });
    // The caller cannot choose intrastate/interstate treatment. It is derived from
    // the registered supplier state and normalized destination/place-of-supply state.
    const stateCode = jurisdiction[0].destination_state;
    const supplyInterstate = jurisdiction[0].origin_state !== jurisdiction[0].destination_state;
    const rows = await sequelize.query<{
      variant_id: string; sku: string; product_name: string; tax_code: string | null;
      quantity: string; mrp_minor: string; selling_price_minor: string; is_tax_inclusive: boolean;
      currency_code: string; cgst_bps: number; sgst_bps: number; igst_bps: number; cess_bps: number;
      taxable_minor: string; cgst_minor: string; sgst_minor: string; igst_minor: string; cess_minor: string;
      tax_minor: string; total_minor: string;
    }>(
      `WITH selected_price AS (
         SELECT v.id AS variant_id, v.sku, p.name AS product_name, p.tax_code, p.hsn_sac_code,
                :quantity::numeric AS quantity, i.mrp_minor, i.selling_price_minor,
                i.is_tax_inclusive, pl.currency_code,
                COALESCE(tr.cgst_bps,0) AS cgst_bps,
                COALESCE(tr.sgst_bps,0) AS sgst_bps,
                COALESCE(tr.igst_bps,0) AS igst_bps,
                COALESCE(tr.cess_bps,0) AS cess_bps
           FROM catalogue.product_variants v
           JOIN catalogue.products p ON p.id = v.product_id AND p.tenant_id = v.tenant_id
           JOIN pricing.price_list_items i ON i.variant_id = v.id AND i.tenant_id = v.tenant_id
           JOIN pricing.price_lists pl ON pl.id = i.price_list_id AND pl.tenant_id = v.tenant_id
           LEFT JOIN pricing.tax_codes tc ON tc.tenant_id = p.tenant_id AND tc.code = p.tax_code
           LEFT JOIN LATERAL (
             SELECT r.* FROM pricing.tax_rates r
              WHERE r.tenant_id = p.tenant_id AND r.tax_code_id = tc.id
                AND pricing.normalize_gst_state_code(r.state_code) = :stateCode
                AND r.effective_from <= :asOf::date
                AND (r.effective_to IS NULL OR r.effective_to >= :asOf::date) AND r.is_active=true
              ORDER BY r.effective_from DESC LIMIT 1
           ) tr ON true
          WHERE v.id = :variantId AND v.tenant_id = :tenantId AND v.status = 'active'
            AND p.status = 'active'
            AND (p.tax_code IS NULL OR (tc.is_active=true AND tc.is_archived=false AND (tc.tax_treatment <> 'taxable' OR tr.id IS NOT NULL)))
            AND pl.status = 'active' AND pl.valid_from <= :asOf::date
            AND (pl.valid_to IS NULL OR pl.valid_to >= :asOf::date)
            AND pl.channel IN (:channel, 'all')
            AND (pl.store_id IS NULL OR pl.store_id = :storeId)
          ORDER BY (pl.store_id IS NOT NULL) DESC, pl.priority ASC, pl.valid_from DESC
          LIMIT 1
       ), amounts AS (
         SELECT sp.*,
           ROUND(sp.selling_price_minor::numeric * sp.quantity, 0) AS gross_or_base,
           (CASE WHEN :supplyInterstate
              THEN sp.igst_bps
              ELSE sp.cgst_bps + sp.sgst_bps
            END + sp.cess_bps) AS total_bps
         FROM selected_price sp
       ), taxable AS (
         SELECT a.*,
           CASE WHEN a.is_tax_inclusive
             THEN ROUND(a.gross_or_base * 10000 / (10000 + a.total_bps), 0)
             ELSE a.gross_or_base END AS taxable_minor,
           CASE WHEN a.is_tax_inclusive
             THEN a.gross_or_base - ROUND(a.gross_or_base * 10000 / (10000 + a.total_bps), 0)
             ELSE ROUND(a.gross_or_base * a.total_bps / 10000, 0) END AS tax_minor
         FROM amounts a
       )
       SELECT variant_id, sku, product_name, tax_code, hsn_sac_code, quantity::text,
              mrp_minor::text, selling_price_minor::text, is_tax_inclusive, currency_code,
              cgst_bps, sgst_bps, igst_bps, cess_bps, taxable_minor::text, tax_minor::text,
              CASE WHEN :supplyInterstate THEN '0' ELSE ROUND(taxable_minor * cgst_bps / 10000,0)::text END AS cgst_minor,
              CASE WHEN :supplyInterstate THEN '0' ELSE ROUND(taxable_minor * sgst_bps / 10000,0)::text END AS sgst_minor,
              CASE WHEN :supplyInterstate THEN ROUND(taxable_minor * igst_bps / 10000,0)::text ELSE '0' END AS igst_minor,
              ROUND(taxable_minor * cess_bps / 10000,0)::text AS cess_minor,
              (taxable_minor + tax_minor)::text AS total_minor
         FROM taxable`,
      { replacements: { tenantId, ...input, stateCode, storeId: input.storeId ?? null,
        supplyInterstate, asOf: input.asOf ?? new Date().toISOString().slice(0,10) },
        type: QueryTypes.SELECT, transaction }
    );
    if (!rows.length) throw Object.assign(new Error("ACTIVE_PRICE_OR_EFFECTIVE_TAX_RATE_NOT_FOUND"), { statusCode: 404 });
    return rows[0];
  });
}

export async function listPriceHistory(tenantId: string, variantId: string) {
  return withTenantTransaction(tenantId, transaction => sequelize.query(
    `SELECT h.id, h.price_list_id, h.variant_id, h.mrp_minor, h.selling_price_minor,
            h.purchase_cost_minor, h.is_tax_inclusive, h.changed_at, h.changed_by
       FROM pricing.price_history h
      WHERE h.tenant_id = :tenantId AND h.variant_id = :variantId
      ORDER BY h.changed_at DESC LIMIT 100`,
    { replacements: { tenantId, variantId }, type: QueryTypes.SELECT, transaction }
  ));
}

export async function listTaxCodes(tenantId: string, includeArchived = false) {
  return withTenantTransaction(tenantId, transaction => sequelize.query(
    `SELECT tc.id,tc.code,tc.description,tc.hsn_sac_code,tc.supply_type,tc.tax_treatment,
            tc.reverse_charge,tc.is_active,tc.is_archived,tc.created_at,tc.updated_at,
            COUNT(tr.id)::int AS rate_versions
       FROM pricing.tax_codes tc
       LEFT JOIN pricing.tax_rates tr ON tr.tax_code_id=tc.id AND tr.tenant_id=tc.tenant_id
      WHERE tc.tenant_id=:tenantId AND (:includeArchived OR tc.is_archived=false)
      GROUP BY tc.id ORDER BY tc.code`,
    { replacements: { tenantId, includeArchived }, type: QueryTypes.SELECT, transaction }
  ));
}

export async function updateTaxCode(tenantId: string, taxCodeId: string, input: {
  description?: string; hsnSacCode?: string | null; supplyType?: "goods" | "services";
  taxTreatment?: "taxable" | "nil_rated" | "exempt" | "non_gst"; reverseCharge?: boolean;
}, actorUserId?: string) {
  return withTenantTransaction(tenantId, async transaction => {
    const rows = await sequelize.query(
      `UPDATE pricing.tax_codes SET
         description=COALESCE(:description,description),
         hsn_sac_code=CASE WHEN :setHsn THEN :hsnSacCode ELSE hsn_sac_code END,
         supply_type=COALESCE(:supplyType,supply_type),
         tax_treatment=COALESCE(:taxTreatment,tax_treatment),
         reverse_charge=COALESCE(:reverseCharge,reverse_charge),updated_at=now()
       WHERE id=:taxCodeId AND tenant_id=:tenantId AND is_archived=false
       RETURNING id,code,description,hsn_sac_code,supply_type,tax_treatment,reverse_charge,is_active`,
      { replacements: { tenantId,taxCodeId,description:input.description ?? null,
        setHsn:Object.prototype.hasOwnProperty.call(input,"hsnSacCode"),hsnSacCode:input.hsnSacCode ?? null,
        supplyType:input.supplyType ?? null,taxTreatment:input.taxTreatment ?? null,
        reverseCharge:input.reverseCharge ?? null }, type:QueryTypes.SELECT,transaction }
    );
    if (!rows.length) throw Object.assign(new Error("TAX_CODE_NOT_FOUND"),{statusCode:404});
    await auditTaxMutation(transaction,tenantId,"tax_code.updated",taxCodeId,actorUserId,{fields:Object.keys(input)});
    return rows[0];
  });
}

export async function setTaxCodeStatus(tenantId: string, taxCodeId: string, active: boolean, actorUserId?: string) {
  return withTenantTransaction(tenantId, async transaction => {
    const rows = await sequelize.query(
      `UPDATE pricing.tax_codes SET is_active=:active,updated_at=now()
        WHERE id=:taxCodeId AND tenant_id=:tenantId AND is_archived=false
        RETURNING id,code,is_active`,
      { replacements:{tenantId,taxCodeId,active},type:QueryTypes.SELECT,transaction }
    );
    if (!rows.length) throw Object.assign(new Error("TAX_CODE_NOT_FOUND"),{statusCode:404});
    await auditTaxMutation(transaction,tenantId,active ? "tax_code.activated" : "tax_code.deactivated",taxCodeId,actorUserId);
    return rows[0];
  });
}

export async function archiveTaxCode(tenantId: string, taxCodeId: string, actorUserId?: string) {
  return withTenantTransaction(tenantId, async transaction => {
    const rows = await sequelize.query(
      `UPDATE pricing.tax_codes SET is_active=false,is_archived=true,archived_at=now(),updated_at=now()
        WHERE id=:taxCodeId AND tenant_id=:tenantId AND is_archived=false
        RETURNING id,code,is_active,is_archived,archived_at`,
      { replacements:{tenantId,taxCodeId},type:QueryTypes.SELECT,transaction }
    );
    if (!rows.length) throw Object.assign(new Error("TAX_CODE_NOT_FOUND"),{statusCode:404});
    await auditTaxMutation(transaction,tenantId,"tax_code.archived",taxCodeId,actorUserId);
    return rows[0];
  });
}

export async function listTaxRates(tenantId: string, taxCodeId: string) {
  return withTenantTransaction(tenantId, async transaction => {
    const codes = await sequelize.query<{id:string}>(
      `SELECT id FROM pricing.tax_codes WHERE id=:taxCodeId AND tenant_id=:tenantId`,
      {replacements:{tenantId,taxCodeId},type:QueryTypes.SELECT,transaction}
    );
    if (!codes.length) throw Object.assign(new Error("TAX_CODE_NOT_FOUND"),{statusCode:404});
    return sequelize.query(
      `SELECT id,pricing.normalize_gst_state_code(state_code) AS state_code,cgst_bps,sgst_bps,igst_bps,cess_bps,rate_label,effective_from,effective_to,is_active,created_at
         FROM pricing.tax_rates WHERE tenant_id=:tenantId AND tax_code_id=:taxCodeId
        ORDER BY state_code,effective_from DESC`,
      {replacements:{tenantId,taxCodeId},type:QueryTypes.SELECT,transaction}
    );
  });
}

export async function deactivateTaxRate(tenantId: string, taxCodeId: string, rateId: string, actorUserId?: string) {
  return withTenantTransaction(tenantId, async transaction => {
    const rows = await sequelize.query(
      `UPDATE pricing.tax_rates SET is_active=false,updated_at=now()
        WHERE id=:rateId AND tax_code_id=:taxCodeId AND tenant_id=:tenantId AND is_active=true
        RETURNING id,state_code,effective_from,effective_to,is_active`,
      {replacements:{tenantId,taxCodeId,rateId},type:QueryTypes.SELECT,transaction}
    );
    if (!rows.length) throw Object.assign(new Error("TAX_RATE_NOT_FOUND"),{statusCode:404});
    await auditTaxMutation(transaction,tenantId,"tax_rate.deactivated",rateId,actorUserId,{taxCodeId});
    return rows[0];
  });
}
