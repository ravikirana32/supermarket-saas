import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";
import { quotePrice } from "../pricing/service.js";

export type StorefrontInput={
 slug:string;displayName:string;tagline?:string|null;description?:string|null;
 primaryColor:string;accentColor:string;supportEmail?:string|null;supportPhone?:string|null;
 deliveryEnabled:boolean;pickupEnabled:boolean;minimumOrderMinor:string;
 seoTitle?:string|null;seoDescription?:string|null;
};
export async function upsertStorefront(tenantId:string,storeId:string,input:StorefrontInput){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`
   INSERT INTO commerce.storefronts(tenant_id,store_id,slug,display_name,tagline,description,
    primary_color,accent_color,currency_code,locale,support_email,support_phone,delivery_enabled,pickup_enabled,
    minimum_order_minor,seo_title,seo_description)
   SELECT :tenantId,s.id,:slug,:displayName,:tagline,:description,:primaryColor,:accentColor,s.currency_code,s.locale,
    :supportEmail,:supportPhone,:deliveryEnabled,:pickupEnabled,:minimumOrderMinor,:seoTitle,:seoDescription
   FROM store.stores s WHERE s.id=:storeId AND s.tenant_id=:tenantId AND s.status='active'
   ON CONFLICT(store_id) DO UPDATE SET slug=EXCLUDED.slug,display_name=EXCLUDED.display_name,
    tagline=EXCLUDED.tagline,description=EXCLUDED.description,primary_color=EXCLUDED.primary_color,
    accent_color=EXCLUDED.accent_color,currency_code=EXCLUDED.currency_code,locale=EXCLUDED.locale,support_email=EXCLUDED.support_email,support_phone=EXCLUDED.support_phone,
    delivery_enabled=EXCLUDED.delivery_enabled,pickup_enabled=EXCLUDED.pickup_enabled,
    minimum_order_minor=EXCLUDED.minimum_order_minor,seo_title=EXCLUDED.seo_title,
    seo_description=EXCLUDED.seo_description,updated_at=now()
   RETURNING id,slug,"display_name" AS "displayName",status`,
   {replacements:{tenantId,storeId,...input,tagline:input.tagline??null,description:input.description??null,
    supportEmail:input.supportEmail??null,supportPhone:input.supportPhone??null,
    seoTitle:input.seoTitle??null,seoDescription:input.seoDescription??null},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw Object.assign(new Error("ACTIVE_STORE_NOT_FOUND"),{statusCode:404});
  return rows[0];
 });
}
export async function getStorefrontSettings(tenantId:string,storeId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`
  SELECT id,slug,display_name AS "displayName",tagline,description,primary_color AS "primaryColor",
   accent_color AS "accentColor",currency_code AS "currencyCode",locale,support_email AS "supportEmail",
   support_phone AS "supportPhone",delivery_enabled AS "deliveryEnabled",pickup_enabled AS "pickupEnabled",
   minimum_order_minor::text AS "minimumOrderMinor",status,seo_title AS "seoTitle",
   seo_description AS "seoDescription"
  FROM commerce.storefronts WHERE tenant_id=:tenantId AND store_id=:storeId`,
  {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx}).then(rows=>rows[0]??null));
}
export async function setStorefrontStatus(tenantId:string,storeId:string,status:"published"|"draft"|"suspended"){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`UPDATE commerce.storefronts SET status=:status,updated_at=now()
   WHERE tenant_id=:tenantId AND store_id=:storeId RETURNING id,slug,status`,
   {replacements:{tenantId,storeId,status},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw Object.assign(new Error("STOREFRONT_NOT_CONFIGURED"),{statusCode:404});
  return rows[0];
 });
}
async function resolvePublicStore(tenantSlug:string,storeSlug:string,storeCode:string){
 const tenants=await sequelize.query<any>(`SELECT id FROM tenant.tenants WHERE slug=:tenantSlug AND status='active' LIMIT 1`,
  {replacements:{tenantSlug},type:QueryTypes.SELECT});
 if(!tenants.length)throw Object.assign(new Error("STOREFRONT_NOT_FOUND"),{statusCode:404});
 const tenantId=tenants[0].id;
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`
  SELECT sf.*,s.id AS store_id,s.name AS store_name,s.code AS store_code,s.currency_code AS store_currency,
   s.locale AS store_locale,s.phone AS store_phone,s.email AS store_email,
   a.city,a.state_code,a.postal_code
  FROM commerce.storefronts sf JOIN store.stores s ON s.id=sf.store_id AND s.tenant_id=sf.tenant_id
  LEFT JOIN LATERAL(SELECT city,state_code,postal_code FROM store.store_addresses
   WHERE tenant_id=s.tenant_id AND store_id=s.id AND address_type='registered' ORDER BY created_at LIMIT 1)a ON true
  WHERE sf.tenant_id=:tenantId AND sf.slug=:storeSlug AND s.code=:storeCode
   AND sf.status='published' AND s.status='active' LIMIT 1`,
  {replacements:{tenantId,storeSlug,storeCode},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)throw Object.assign(new Error("STOREFRONT_NOT_FOUND"),{statusCode:404});
 return {tenantId,store:rows[0]};
}
export async function getPublicCheckoutContext(tenantSlug:string,storeSlug:string,storeCode:string){
 const {tenantId,store}=await resolvePublicStore(tenantSlug,storeSlug,storeCode);
 return {tenantId,storeId:store.store_id,storeCode:store.store_code,deliveryEnabled:Boolean(store.delivery_enabled),
  pickupEnabled:Boolean(store.pickup_enabled),currencyCode:store.currency_code,stateCode:store.state_code};
}
export async function getPublicStorefront(tenantSlug:string,storeSlug:string,storeCode:string){
 const {store}=await resolvePublicStore(tenantSlug,storeSlug,storeCode);
 return {storeId:store.store_id,slug:store.slug,storeCode:store.store_code,displayName:store.display_name,tagline:store.tagline,
  description:store.description,primaryColor:store.primary_color,accentColor:store.accent_color,
  currencyCode:store.currency_code,locale:store.locale,supportEmail:store.support_email,
  supportPhone:store.support_phone,deliveryEnabled:store.delivery_enabled,pickupEnabled:store.pickup_enabled,
  minimumOrderMinor:String(store.minimum_order_minor),seoTitle:store.seo_title,seoDescription:store.seo_description,
  location:{city:store.city,stateCode:store.state_code,postalCode:store.postal_code}};
}
export async function listPublicCategories(tenantSlug:string,storeSlug:string,storeCode:string){
 const {tenantId,store}=await resolvePublicStore(tenantSlug,storeSlug,storeCode);
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`
  SELECT DISTINCT c.id,c.name,c.code
  FROM catalogue.product_categories c
  JOIN catalogue.products p ON p.category_id=c.id AND p.tenant_id=c.tenant_id
  JOIN catalogue.tenant_assortments ta ON ta.product_id=p.id AND ta.tenant_id=p.tenant_id AND ta.is_enabled
  LEFT JOIN catalogue.store_assortments sa ON sa.product_id=p.id AND sa.tenant_id=p.tenant_id AND sa.store_id=:storeId
  WHERE c.tenant_id=:tenantId AND c.status='active' AND p.status='active' AND COALESCE(sa.is_enabled,true)
  ORDER BY c.name`,
  {replacements:{tenantId,storeId:store.store_id},type:QueryTypes.SELECT,transaction:tx}));
}
export async function listPublicProducts(tenantSlug:string,storeSlug:string,storeCode:string,input:{search?:string;categoryId?:string;variantId?:string;limit:number;offset:number}){
 const {tenantId,store}=await resolvePublicStore(tenantSlug,storeSlug,storeCode);
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`
  SELECT p.id AS "productId",p.name,p.description,p.product_type AS "productType",p.tax_code AS "taxCode",
   p.category_id AS "categoryId",c.name AS "categoryName",v.id AS "variantId",v.sku,v.barcode,
   v.variant_name AS "variantName",v.attributes,u.symbol AS "unitSymbol",
   (SELECT json_agg(json_build_object('id',m.id,'altText',m.alt_text,'sortOrder',m.sort_order)
    ORDER BY m.sort_order) FROM catalogue.product_media m
    WHERE m.tenant_id=p.tenant_id AND m.product_id=p.id) AS media,
   COALESCE((SELECT SUM(b.on_hand-b.reserved-b.damaged-b.quarantined)
    FROM inventory.stock_balances b JOIN store.warehouses w ON w.id=b.warehouse_id AND w.tenant_id=b.tenant_id
    WHERE b.tenant_id=p.tenant_id AND b.variant_id=v.id AND w.store_id=:storeId),0)::text AS "availableQuantity"
  FROM catalogue.products p
  JOIN catalogue.tenant_assortments ta ON ta.tenant_id=p.tenant_id AND ta.product_id=p.id AND ta.is_enabled
  LEFT JOIN catalogue.store_assortments sa ON sa.tenant_id=p.tenant_id AND sa.product_id=p.id AND sa.store_id=:storeId
  JOIN catalogue.product_variants v ON v.tenant_id=p.tenant_id AND v.product_id=p.id AND v.status='active'
  LEFT JOIN catalogue.product_categories c ON c.id=p.category_id AND c.tenant_id=p.tenant_id
  JOIN catalogue.units_of_measure u ON u.id=v.uom_id
  WHERE p.tenant_id=:tenantId AND p.status='active' AND COALESCE(sa.is_enabled,true)
   AND (:search IS NULL OR p.name ILIKE :pattern OR v.sku ILIKE :pattern OR v.barcode ILIKE :pattern)
   AND (:categoryId IS NULL OR p.category_id=:categoryId)
   AND (:variantId IS NULL OR v.id=:variantId)
  ORDER BY p.name,v.sku LIMIT :limit OFFSET :offset`,
  {replacements:{tenantId,storeId:store.store_id,search:input.search??null,
   pattern:input.search?`%${input.search}%`:null,categoryId:input.categoryId??null,variantId:input.variantId??null,
   limit:input.limit,offset:input.offset},type:QueryTypes.SELECT,transaction:tx}));
 const result=[];
 for(const row of rows){
  let price=null;
  try{
   if(store.state_code)price=await quotePrice(tenantId,{variantId:row.variantId,quantity:"1",channel:"ecommerce",
    storeId:store.store_id,stateCode:store.state_code,supplyInterstate:false});
  }catch{/* An unpriced item remains visible to the store operator only after price setup; customer sees unavailable price. */}
  result.push({...row,price:price?{currencyCode:price.currency_code,sellingPriceMinor:price.selling_price_minor,
   totalMinor:price.total_minor,taxMinor:price.tax_minor}:null,
   availability:Number(row.availableQuantity)>0?"in_stock":"out_of_stock"});
 }
 return result;
}
export async function getPublicProduct(tenantSlug:string,storeSlug:string,storeCode:string,variantId:string){
 const rows=await listPublicProducts(tenantSlug,storeSlug,storeCode,{variantId,limit:1,offset:0});
 const product=rows.find(x=>x.variantId===variantId);
 if(!product)throw Object.assign(new Error("PRODUCT_NOT_FOUND"),{statusCode:404});
 return product;
}
