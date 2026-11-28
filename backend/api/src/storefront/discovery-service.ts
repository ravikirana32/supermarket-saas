import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";

export type DiscoveryFilters={
 search?:string;city?:string;stateCode?:string;postalCode?:string;storeType?:string;
 category?:string;fulfilment?: "delivery"|"pickup";latitude?:number;longitude?:number;
 radiusKm?:number;openNow?:boolean;featured?:boolean;limit:number;offset:number;
};
const fail=(code:string,statusCode=404)=>Object.assign(new Error(code),{statusCode});
async function activeTenantIds(){
 return sequelize.query<any>(`SELECT id,slug FROM tenant.tenants WHERE status='active' ORDER BY id`,
  {type:QueryTypes.SELECT});
}
function distanceExpression(){
 return `CASE WHEN a.latitude IS NULL OR a.longitude IS NULL OR CAST(:latitude AS double precision) IS NULL OR CAST(:longitude AS double precision) IS NULL THEN NULL
 ELSE 6371 * 2 * asin(sqrt(LEAST(1,
  power(sin(radians(a.latitude::float8-CAST(:latitude AS double precision))/2),2)+
  cos(radians(CAST(:latitude AS double precision)))*cos(radians(a.latitude::float8))*power(sin(radians(a.longitude::float8-CAST(:longitude AS double precision))/2),2)
  ))) END`;
}
const hoursExpression=`COALESCE((SELECT json_agg(json_build_object('weekday',h.weekday,'isClosed',h.is_closed,
 'opensAt',CASE WHEN h.is_closed THEN NULL ELSE to_char(h.opens_at,'HH24:MI') END,
 'closesAt',CASE WHEN h.is_closed THEN NULL ELSE to_char(h.closes_at,'HH24:MI') END) ORDER BY h.weekday)
 FROM store.store_operating_hours h WHERE h.tenant_id=s.tenant_id AND h.store_id=s.id),'[]'::json)`;
const openNowExpression=`EXISTS(
 SELECT 1 FROM store.store_operating_hours oh
 WHERE oh.tenant_id=s.tenant_id AND oh.store_id=s.id
 AND oh.weekday=EXTRACT(DOW FROM (now() AT TIME ZONE s.timezone))::int
 AND oh.is_closed=false
 AND (now() AT TIME ZONE s.timezone)::time >= oh.opens_at
 AND (now() AT TIME ZONE s.timezone)::time < oh.closes_at
)`;
export async function listMarketplaceStores(filters:DiscoveryFilters){
 const tenants=await activeTenantIds();
 const results:any[]=[];
 for(const tenant of tenants){
  const rows=await withTenantTransaction(tenant.id,tx=>sequelize.query<any>(`
   SELECT t.slug AS "tenantSlug",s.id AS "storeId",s.code AS "storeCode",s.name AS "storeName",
    s.store_type AS "storeType",s.timezone,s.currency_code AS "currencyCode",s.locale,
    sf.slug,sf.display_name AS "displayName",sf.tagline,sf.description,sf.primary_color AS "primaryColor",
    sf.accent_color AS "accentColor",sf.delivery_enabled AS "deliveryEnabled",sf.pickup_enabled AS "pickupEnabled",
    sf.minimum_order_minor::text AS "minimumOrderMinor",sf.support_phone AS "supportPhone",
    sf.support_email AS "supportEmail",a.line1,a.locality,a.city,a.district,a.state_code AS "stateCode",
    a.postal_code AS "postalCode",a.country_code AS "countryCode",a.latitude::float8 AS latitude,a.longitude::float8 AS longitude,
    COALESCE(dp.featured,false) AS featured,COALESCE(dp.accepting_orders,true) AS "acceptingOrders",
    COALESCE(dp.category_codes,ARRAY[]::text[]) AS "categoryCodes",
    COALESCE(dp.service_cities,ARRAY[]::text[]) AS "serviceCities",
    COALESCE(dp.service_postal_codes,ARRAY[]::text[]) AS "servicePostalCodes",
    dp.delivery_radius_km AS "deliveryRadiusKm",dp.pickup_instructions AS "pickupInstructions",
    dp.delivery_instructions AS "deliveryInstructions",
    ${hoursExpression} AS "operatingHours",(${openNowExpression}) AS "isOpenNow",
    ${distanceExpression()} AS "distanceKm"
   FROM commerce.storefronts sf
   JOIN store.stores s ON s.id=sf.store_id AND s.tenant_id=sf.tenant_id
   JOIN tenant.tenants t ON t.id=s.tenant_id
   LEFT JOIN commerce.store_discovery_profiles dp ON dp.tenant_id=s.tenant_id AND dp.store_id=s.id
   LEFT JOIN LATERAL(SELECT line1,locality,city,district,state_code,postal_code,country_code,latitude,longitude
    FROM store.store_addresses WHERE tenant_id=s.tenant_id AND store_id=s.id AND address_type='registered'
    ORDER BY created_at LIMIT 1)a ON true
   WHERE sf.tenant_id=:tenantId AND sf.status='published' AND s.status='active'
    AND COALESCE(dp.show_in_marketplace,true)=true
    AND (CAST(:search AS text) IS NULL OR sf.display_name ILIKE :pattern OR s.name ILIKE :pattern OR COALESCE(a.city,'') ILIKE :pattern OR COALESCE(a.locality,'') ILIKE :pattern OR s.code ILIKE :pattern)
    AND (:city IS NULL OR lower(COALESCE(a.city,''))=lower(:city) OR lower(COALESCE(a.locality,''))=lower(:city))
    AND (:stateCode IS NULL OR upper(COALESCE(a.state_code,''))=upper(:stateCode))
    AND (:postalCode IS NULL OR a.postal_code=:postalCode OR :postalCode=ANY(COALESCE(dp.service_postal_codes,ARRAY[]::text[]))
      OR EXISTS(SELECT 1 FROM unnest(COALESCE(dp.service_cities,ARRAY[]::text[])) sc WHERE lower(sc)=lower(COALESCE(:city,'')))
      OR (dp.delivery_radius_km IS NOT NULL AND (${distanceExpression()})<=dp.delivery_radius_km))
    AND (:storeType IS NULL OR s.store_type=:storeType)
    AND (:category IS NULL OR :category=ANY(COALESCE(dp.category_codes,ARRAY[]::text[])) OR s.store_type=:category)
    AND (:fulfilment IS NULL OR (:fulfilment='delivery' AND sf.delivery_enabled=true) OR (:fulfilment='pickup' AND sf.pickup_enabled=true))
    AND (:featured=false OR COALESCE(dp.featured,false)=true)
    AND (:openNow=false OR (${openNowExpression}))
    AND (CAST(:radiusKm AS numeric) IS NULL OR ((${distanceExpression()}) IS NOT NULL AND (${distanceExpression()})<=:radiusKm))
    AND (:fulfilment IS DISTINCT FROM 'delivery' OR :postalCode IS NULL OR cardinality(COALESCE(dp.service_postal_codes,ARRAY[]::text[]))=0 OR :postalCode=ANY(dp.service_postal_codes)
      OR EXISTS(SELECT 1 FROM unnest(COALESCE(dp.service_cities,ARRAY[]::text[])) sc WHERE lower(sc)=lower(COALESCE(:city,'#')))
      OR (dp.delivery_radius_km IS NOT NULL AND (${distanceExpression()})<=dp.delivery_radius_km))
   ORDER BY COALESCE(dp.featured,false) DESC,(${openNowExpression}) DESC,
    CASE WHEN CAST(:latitude AS double precision) IS NULL THEN NULL ELSE (${distanceExpression()}) END ASC NULLS LAST,sf.display_name
   LIMIT 100`,
   {replacements:{tenantId:tenant.id,search:filters.search??null,pattern:filters.search?`%${filters.search}%`:null,
    city:filters.city??null,stateCode:filters.stateCode??null,postalCode:filters.postalCode??null,
    storeType:filters.storeType??null,category:filters.category??null,fulfilment:filters.fulfilment??null,
    featured:filters.featured??false,openNow:filters.openNow??false,latitude:filters.latitude??null,
    longitude:filters.longitude??null,radiusKm:filters.radiusKm??null},type:QueryTypes.SELECT,transaction:tx}));
  results.push(...rows);
 }
 results.sort((a,b)=>Number(b.featured)-Number(a.featured)||
  (filters.latitude!==undefined?(Number(a.distanceKm??1e9)-Number(b.distanceKm??1e9)):0)||
  a.displayName.localeCompare(b.displayName));
 for(const item of results){
  if(!item.deliveryEnabled)item.deliveryServiceability="not_offered";
  else if(filters.postalCode){
   const postalMatch=(item.servicePostalCodes??[]).includes(filters.postalCode);
   const cityMatch=!!filters.city&&(item.serviceCities??[]).some((v:string)=>v.toLowerCase()===filters.city!.toLowerCase());
   const storePostalMatch=item.postalCode===filters.postalCode;
   item.deliveryServiceability=postalMatch||cityMatch||storePostalMatch?"configured_match":
    ((item.servicePostalCodes??[]).length===0&&(item.serviceCities??[]).length===0&&item.deliveryRadiusKm==null?"check_at_checkout":"not_configured_for_location");
  }else if(filters.latitude!==undefined&&item.distanceKm!=null&&item.deliveryRadiusKm!=null){
   item.deliveryServiceability=Number(item.distanceKm)<=Number(item.deliveryRadiusKm)?"within_radius":"outside_radius";
  }else item.deliveryServiceability="check_at_checkout";
 }
 const total=results.length;
 return {items:results.slice(filters.offset,filters.offset+filters.limit),page:{limit:filters.limit,offset:filters.offset,total,hasMore:filters.offset+filters.limit<total}};
}
export async function getMarketplaceStore(tenantSlug:string,storeSlug:string,storeCode:string){
 const tenantRows=await sequelize.query<any>(`SELECT id FROM tenant.tenants WHERE slug=:tenantSlug AND status='active' LIMIT 1`,
  {replacements:{tenantSlug},type:QueryTypes.SELECT});
 if(!tenantRows.length)throw fail("STORE_NOT_FOUND");
 const tenantId=tenantRows[0].id;
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`
  SELECT t.slug AS "tenantSlug",s.id AS "storeId",s.code AS "storeCode",s.name AS "storeName",s.store_type AS "storeType",
   s.timezone,s.currency_code AS "currencyCode",sf.slug,sf.display_name AS "displayName",sf.tagline,sf.description,
   sf.primary_color AS "primaryColor",sf.accent_color AS "accentColor",sf.delivery_enabled AS "deliveryEnabled",
   sf.pickup_enabled AS "pickupEnabled",sf.minimum_order_minor::text AS "minimumOrderMinor",
   sf.support_phone AS "supportPhone",sf.support_email AS "supportEmail",a.line1,a.locality,a.city,a.district,
   a.state_code AS "stateCode",a.postal_code AS "postalCode",a.country_code AS "countryCode",
   a.latitude::float8 AS latitude,a.longitude::float8 AS longitude,
   COALESCE(dp.featured,false) AS featured,COALESCE(dp.accepting_orders,true) AS "acceptingOrders",
   COALESCE(dp.category_codes,ARRAY[]::text[]) AS "categoryCodes",dp.delivery_radius_km AS "deliveryRadiusKm",
   dp.pickup_instructions AS "pickupInstructions",dp.delivery_instructions AS "deliveryInstructions",
   ${hoursExpression} AS "operatingHours",(${openNowExpression}) AS "isOpenNow"
  FROM commerce.storefronts sf JOIN store.stores s ON s.id=sf.store_id AND s.tenant_id=sf.tenant_id
  JOIN tenant.tenants t ON t.id=s.tenant_id
  LEFT JOIN commerce.store_discovery_profiles dp ON dp.tenant_id=s.tenant_id AND dp.store_id=s.id
  LEFT JOIN LATERAL(SELECT line1,locality,city,district,state_code,postal_code,country_code,latitude,longitude
   FROM store.store_addresses WHERE tenant_id=s.tenant_id AND store_id=s.id AND address_type='registered' ORDER BY created_at LIMIT 1)a ON true
  WHERE sf.tenant_id=:tenantId AND t.slug=:tenantSlug AND sf.slug=:storeSlug AND s.code=:storeCode
   AND sf.status='published' AND s.status='active' AND COALESCE(dp.show_in_marketplace,true)=true LIMIT 1`,
  {replacements:{tenantId,tenantSlug,storeSlug,storeCode},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)throw fail("STORE_NOT_FOUND");
 return rows[0];
}
export async function getDiscoveryProfile(tenantId:string,storeId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT show_in_marketplace AS "showInMarketplace",
 accepting_orders AS "acceptingOrders",featured,"category_codes" AS "categoryCodes","service_cities" AS "serviceCities",
 service_postal_codes AS "servicePostalCodes",delivery_radius_km AS "deliveryRadiusKm",
 pickup_instructions AS "pickupInstructions",delivery_instructions AS "deliveryInstructions"
 FROM commerce.store_discovery_profiles WHERE tenant_id=:tenantId AND store_id=:storeId`,
 {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx}).then(r=>r[0]??null));
}
export async function upsertDiscoveryProfile(tenantId:string,storeId:string,input:any){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`INSERT INTO commerce.store_discovery_profiles
   (tenant_id,store_id,show_in_marketplace,accepting_orders,featured,category_codes,service_cities,service_postal_codes,
    delivery_radius_km,pickup_instructions,delivery_instructions)
   SELECT :tenantId,s.id,:showInMarketplace,:acceptingOrders,:featured,:categoryCodes,:serviceCities,:servicePostalCodes,
    :deliveryRadiusKm,:pickupInstructions,:deliveryInstructions FROM store.stores s
   JOIN commerce.storefronts sf ON sf.store_id=s.id AND sf.tenant_id=s.tenant_id
   WHERE s.id=:storeId AND s.tenant_id=:tenantId
   ON CONFLICT(tenant_id,store_id) DO UPDATE SET show_in_marketplace=EXCLUDED.show_in_marketplace,
    accepting_orders=EXCLUDED.accepting_orders,featured=EXCLUDED.featured,category_codes=EXCLUDED.category_codes,
    service_cities=EXCLUDED.service_cities,service_postal_codes=EXCLUDED.service_postal_codes,
    delivery_radius_km=EXCLUDED.delivery_radius_km,pickup_instructions=EXCLUDED.pickup_instructions,
    delivery_instructions=EXCLUDED.delivery_instructions,updated_at=now()
   RETURNING show_in_marketplace AS "showInMarketplace",accepting_orders AS "acceptingOrders",featured,
    category_codes AS "categoryCodes",service_cities AS "serviceCities",service_postal_codes AS "servicePostalCodes",
    delivery_radius_km AS "deliveryRadiusKm",pickup_instructions AS "pickupInstructions",delivery_instructions AS "deliveryInstructions"`,
   {replacements:{tenantId,storeId,...input,deliveryRadiusKm:input.deliveryRadiusKm??null,
    pickupInstructions:input.pickupInstructions??null,deliveryInstructions:input.deliveryInstructions??null},
    type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("PUBLISHED_STOREFRONT_REQUIRED");
  return rows[0];
 });
}
