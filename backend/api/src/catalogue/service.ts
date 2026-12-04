import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";

export interface CreateProductInput {
  name: string; description?: string | null; categoryId?: string | null; brandId?: string | null;
  baseUomId: string; productType: "standard" | "weighted" | "bundle" | "service";
  taxCode?: string | null; hsnSacCode?: string | null; isPerishable?: boolean;
  variants: Array<{ sku: string; barcode?: string | null; variantName?: string | null; attributes?: Record<string, unknown>; uomId?: string }>;
}
export async function createProduct(tenantId: string, input: CreateProductInput) {
  const hsnSacCode=input.hsnSacCode?.trim()||null;
  if(hsnSacCode&&!/^[0-9]{4}([0-9]{2}([0-9]{2})?)?$/.test(hsnSacCode))throw Object.assign(new Error("HSN_SAC_CODE_INVALID"),{statusCode:400});
  return withTenantTransaction(tenantId, async transaction => {
    const uom = await sequelize.query<{ id: string }>(
      "SELECT id FROM catalogue.units_of_measure WHERE id = :uomId AND status = 'active'",
      { replacements: { uomId: input.baseUomId }, type: QueryTypes.SELECT, transaction }
    );
    if (!uom.length) throw Object.assign(new Error("BASE_UOM_NOT_FOUND"), { statusCode: 400 });
    if (input.categoryId) {
      const category = await sequelize.query<{ id: string }>(
        "SELECT id FROM catalogue.product_categories WHERE id = :categoryId AND tenant_id = :tenantId AND status = 'active'",
        { replacements: { categoryId: input.categoryId, tenantId }, type: QueryTypes.SELECT, transaction }
      );
      if (!category.length) throw Object.assign(new Error("CATEGORY_NOT_FOUND"), { statusCode: 400 });
    }
    if (input.brandId) {
      const brand = await sequelize.query<{ id: string }>(
        "SELECT id FROM catalogue.brands WHERE id = :brandId AND tenant_id = :tenantId AND status = 'active'",
        { replacements: { brandId: input.brandId, tenantId }, type: QueryTypes.SELECT, transaction }
      );
      if (!brand.length) throw Object.assign(new Error("BRAND_NOT_FOUND"), { statusCode: 400 });
    }
    if (!input.variants.length) throw Object.assign(new Error("AT_LEAST_ONE_VARIANT_REQUIRED"), { statusCode: 400 });
    const productRows = await sequelize.query<{ id: string; name: string; status: string }>(
      `INSERT INTO catalogue.products
        (tenant_id, category_id, brand_id, base_uom_id, name, description, product_type, status, tax_code, hsn_sac_code, is_perishable)
       VALUES (:tenantId, :categoryId, :brandId, :baseUomId, :name, :description, :productType, 'draft', :taxCode, :hsnSacCode, :isPerishable)
       RETURNING id, name, status`,
      { replacements: { tenantId, categoryId: input.categoryId ?? null, brandId: input.brandId ?? null,
        baseUomId: input.baseUomId, name: input.name, description: input.description ?? null,
        productType: input.productType, taxCode: input.taxCode ?? null, hsnSacCode, isPerishable: input.isPerishable ?? false },
        type: QueryTypes.SELECT, transaction }
    );
    const product = productRows[0];
    for (const variant of input.variants) {
      const variantRows = await sequelize.query<{ id: string }>(
        `INSERT INTO catalogue.product_variants
          (tenant_id, product_id, sku, barcode, variant_name, attributes, uom_id)
         VALUES (:tenantId, :productId, :sku, :barcode, :variantName, CAST(:attributes AS jsonb), :uomId)
         RETURNING id`,
        { replacements: { tenantId, productId: product.id, sku: variant.sku,
          barcode: variant.barcode ?? null, variantName: variant.variantName ?? null,
          attributes: JSON.stringify(variant.attributes ?? {}), uomId: variant.uomId ?? input.baseUomId }, type: QueryTypes.SELECT, transaction }
      );
      if (variant.barcode) await sequelize.query(
        `INSERT INTO catalogue.product_variant_barcodes(tenant_id,variant_id,barcode,is_primary)
         VALUES(:tenantId,:variantId,:barcode,true)`,
        { replacements: { tenantId, variantId: variantRows[0].id, barcode: variant.barcode }, transaction }
      );
    }
    await sequelize.query(
      `INSERT INTO catalogue.tenant_assortments (tenant_id, product_id, is_enabled)
       VALUES (:tenantId, :productId, true)`,
      { replacements: { tenantId, productId: product.id }, transaction }
    );
    return product;
  });
}

export async function listProducts(input: {
  tenantId: string; search?: string; categoryId?: string; status?: string;
  limit?: number; offset?: number; sort?: "name" | "created_at";
}) {
  return withTenantTransaction(input.tenantId, transaction => sequelize.query(
    `SELECT p.id, p.name, p.description, p.product_type, p.status, p.tax_code, p.hsn_sac_code, p.is_perishable,
            p.category_id, c.name AS category_name, p.brand_id, b.name AS brand_name,
            p.base_uom_id, u.code AS uom_code,
            COALESCE(json_agg(json_build_object('id', v.id, 'sku', v.sku, 'barcode', v.barcode,
              'variantName', v.variant_name, 'attributes', v.attributes, 'barcodes', COALESCE((SELECT json_agg(json_build_object('barcode',vb.barcode,'barcodeType',vb.barcode_type,'isPrimary',vb.is_primary)) FROM catalogue.product_variant_barcodes vb WHERE vb.tenant_id=v.tenant_id AND vb.variant_id=v.id AND vb.status='active'),'[]'::json))) FILTER (WHERE v.id IS NOT NULL), '[]'::json) AS variants
       FROM catalogue.products p
       JOIN catalogue.tenant_assortments ta ON ta.product_id = p.id AND ta.tenant_id = p.tenant_id AND ta.is_enabled = true
       LEFT JOIN catalogue.product_categories c ON c.id = p.category_id
       LEFT JOIN catalogue.brands b ON b.id = p.brand_id
       JOIN catalogue.units_of_measure u ON u.id = p.base_uom_id
       LEFT JOIN catalogue.product_variants v ON v.product_id = p.id AND v.tenant_id = p.tenant_id AND v.status = 'active'
      WHERE p.tenant_id = :tenantId
        AND (:search IS NULL OR p.name ILIKE :pattern OR EXISTS (
          SELECT 1 FROM catalogue.product_variants vx
           WHERE vx.product_id = p.id AND vx.tenant_id = p.tenant_id
             AND (vx.sku ILIKE :pattern OR vx.barcode ILIKE :pattern OR EXISTS(SELECT 1 FROM catalogue.product_variant_barcodes vbx WHERE vbx.tenant_id=vx.tenant_id AND vbx.variant_id=vx.id AND vbx.status='active' AND vbx.barcode ILIKE :pattern))))
        AND (:categoryId IS NULL OR p.category_id = :categoryId)
        AND (:status IS NULL OR p.status = :status)
      GROUP BY p.id, c.name, b.name, u.code
      ORDER BY ${input.sort === "created_at" ? "p.created_at" : "p.name"} ASC
      LIMIT :limit OFFSET :offset`,
    { replacements: { tenantId: input.tenantId, search: input.search ?? null,
      pattern: input.search ? `%${input.search}%` : null, categoryId: input.categoryId ?? null,
      status: input.status ?? null, limit: Math.min(Math.max(input.limit ?? 25,1),100), offset: Math.max(input.offset ?? 0,0) },
      type: QueryTypes.SELECT, transaction }
  ));
}

export async function setStoreAssortment(tenantId: string, storeId: string, productId: string, isEnabled: boolean) {
  return withTenantTransaction(tenantId, async transaction => {
    const rows = await sequelize.query<{ id: string }>(
      `INSERT INTO catalogue.store_assortments (tenant_id, store_id, product_id, is_enabled)
       SELECT :tenantId, s.id, p.id, :isEnabled
         FROM store.stores s
         JOIN catalogue.products p ON p.id = :productId AND p.tenant_id = :tenantId
         JOIN catalogue.tenant_assortments ta ON ta.product_id = p.id AND ta.tenant_id = p.tenant_id AND ta.is_enabled
        WHERE s.id = :storeId AND s.tenant_id = :tenantId
       ON CONFLICT (store_id, product_id) DO UPDATE SET is_enabled = EXCLUDED.is_enabled, updated_at = now()
       RETURNING id`,
      { replacements: { tenantId, storeId, productId, isEnabled }, type: QueryTypes.SELECT, transaction }
    );
    if (!rows.length) throw Object.assign(new Error("STORE_OR_PRODUCT_NOT_FOUND"), { statusCode: 404 });
    return rows[0];
  });
}

export async function addProductMedia(tenantId: string, productId: string, input: {
  objectKey: string; mimeType: string; fileSizeBytes: number; altText?: string | null; sortOrder?: number;
}) {
  return withTenantTransaction(tenantId, async transaction => {
    const rows = await sequelize.query<{ id: string; object_key: string }>(
      `INSERT INTO catalogue.product_media
        (tenant_id, product_id, object_key, mime_type, file_size_bytes, alt_text, sort_order)
       SELECT :tenantId, p.id, :objectKey, :mimeType, :fileSizeBytes, :altText, :sortOrder
         FROM catalogue.products p WHERE p.id = :productId AND p.tenant_id = :tenantId
       RETURNING id, object_key`,
      { replacements: { tenantId, productId, ...input, altText: input.altText ?? null, sortOrder: input.sortOrder ?? 0 },
        type: QueryTypes.SELECT, transaction }
    );
    if (!rows.length) throw Object.assign(new Error("PRODUCT_NOT_FOUND"), { statusCode: 404 });
    return rows[0];
  });
}

export async function updateProductHsnSacCode(tenantId:string,productId:string,hsnSacCode:string|null){
 const code=hsnSacCode?.trim()||null;
 if(code&&!/^[0-9]{4}([0-9]{2}([0-9]{2})?)?$/.test(code))throw Object.assign(new Error("HSN_SAC_CODE_INVALID"),{statusCode:400});
 return withTenantTransaction(tenantId,async transaction=>{
  const rows=await sequelize.query<any>(`UPDATE catalogue.products SET hsn_sac_code=:code,updated_at=now()
   WHERE tenant_id=:tenantId AND id=:productId RETURNING id,hsn_sac_code AS "hsnSacCode"`,
   {replacements:{tenantId,productId,code},type:QueryTypes.SELECT,transaction});
  if(!rows.length)throw Object.assign(new Error("PRODUCT_NOT_FOUND"),{statusCode:404});
  return rows[0];
 });
}
