import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {getMarketplaceStore as getMarketplaceStoreLegacy,type DiscoveryFilters} from "./discovery-service.js";

const distanceExpression=`CASE WHEN i.latitude IS NULL OR i.longitude IS NULL OR CAST(:latitude AS double precision) IS NULL OR CAST(:longitude AS double precision) IS NULL THEN NULL
 ELSE 6371 * 2 * asin(sqrt(LEAST(1,
  power(sin(radians(i.latitude-CAST(:latitude AS double precision))/2),2)+
  cos(radians(CAST(:latitude AS double precision)))*cos(radians(i.latitude))*power(sin(radians(i.longitude-CAST(:longitude AS double precision))/2),2)
  ))) END`;
const openNowExpression=`EXISTS(SELECT 1 FROM jsonb_array_elements(i.operating_hours) h
 WHERE (h->>'weekday')::int=EXTRACT(DOW FROM (now() AT TIME ZONE i.timezone))::int
 AND COALESCE((h->>'isClosed')::boolean,false)=false
 AND (now() AT TIME ZONE i.timezone)::time >= (h->>'opensAt')::time
 AND (now() AT TIME ZONE i.timezone)::time < (h->>'closesAt')::time)`;

export async function listMarketplaceStores(filters:DiscoveryFilters){
 const rows=await sequelize.query<any>(`SELECT i.tenant_id AS "tenantId",i.store_id AS "storeId",i.tenant_slug AS "tenantSlug",
  i.store_code AS "storeCode",i.store_name AS "storeName",i.store_type AS "storeType",i.timezone,
  i.currency_code AS "currencyCode",i.locale,i.storefront_slug AS slug,i.display_name AS "displayName",
  i.tagline,i.description,i.primary_color AS "primaryColor",i.accent_color AS "accentColor",
  i.delivery_enabled AS "deliveryEnabled",i.pickup_enabled AS "pickupEnabled",
  i.minimum_order_minor::text AS "minimumOrderMinor",i.support_phone AS "supportPhone",i.support_email AS "supportEmail",
  i.line1,i.locality,i.city,i.district,i.state_code AS "stateCode",i.postal_code AS "postalCode",
  i.country_code AS "countryCode",i.latitude,i.longitude,i.featured,i.accepting_orders AS "acceptingOrders",
  i.category_codes AS "categoryCodes",i.service_cities AS "serviceCities",i.service_postal_codes AS "servicePostalCodes",
  i.delivery_radius_km AS "deliveryRadiusKm",i.pickup_instructions AS "pickupInstructions",
  i.delivery_instructions AS "deliveryInstructions",i.operating_hours AS "operatingHours",
  (${openNowExpression}) AS "isOpenNow",(${distanceExpression}) AS "distanceKm",
  COUNT(*) OVER()::int AS "totalCount"
 FROM commerce.marketplace_store_search_index i
 WHERE (CAST(:search AS text) IS NULL OR i.search_document @@ websearch_to_tsquery('simple',:search)
   OR i.display_name ILIKE :pattern OR i.store_name ILIKE :pattern)
  AND (:city IS NULL OR lower(COALESCE(i.city,''))=lower(:city) OR lower(COALESCE(i.locality,''))=lower(:city)
   OR EXISTS(SELECT 1 FROM unnest(i.service_cities) c WHERE lower(c)=lower(:city)))
  AND (:stateCode IS NULL OR upper(COALESCE(i.state_code,''))=upper(:stateCode))
  AND (:postalCode IS NULL OR i.postal_code=:postalCode OR :postalCode=ANY(i.service_postal_codes))
  AND (:storeType IS NULL OR i.store_type=:storeType)
  AND (:category IS NULL OR :category=ANY(i.category_codes) OR i.store_type=:category)
  AND (:fulfilment IS NULL OR (:fulfilment='delivery' AND i.delivery_enabled=true) OR (:fulfilment='pickup' AND i.pickup_enabled=true))
  AND (:featured=false OR i.featured=true)
  AND (:openNow=false OR (${openNowExpression}))
  AND (CAST(:radiusKm AS numeric) IS NULL OR ((${distanceExpression}) IS NOT NULL AND (${distanceExpression})<=:radiusKm))
  AND (:fulfilment IS DISTINCT FROM 'delivery' OR :postalCode IS NULL OR cardinality(i.service_postal_codes)=0
   OR :postalCode=ANY(i.service_postal_codes)
   OR EXISTS(SELECT 1 FROM unnest(i.service_cities) c WHERE lower(c)=lower(COALESCE(:city,'#')))
   OR (i.delivery_radius_km IS NOT NULL AND (${distanceExpression})<=i.delivery_radius_km))
 ORDER BY i.featured DESC,i.accepting_orders DESC,(${openNowExpression}) DESC,
  i.click_count DESC,CASE WHEN CAST(:latitude AS double precision) IS NULL THEN NULL ELSE (${distanceExpression}) END ASC NULLS LAST,
  i.display_name
 LIMIT :limit OFFSET :offset`,{replacements:{search:filters.search??null,pattern:filters.search?`%${filters.search}%`:null,
  city:filters.city??null,stateCode:filters.stateCode??null,postalCode:filters.postalCode??null,
  storeType:filters.storeType??null,category:filters.category??null,fulfilment:filters.fulfilment??null,
  featured:filters.featured??false,openNow:filters.openNow??false,latitude:filters.latitude??null,
  longitude:filters.longitude??null,radiusKm:filters.radiusKm??null,limit:filters.limit,offset:filters.offset},
  type:QueryTypes.SELECT});
 const total=Number(rows[0]?.totalCount??0);
 const items=rows.map(({tenantId,storeId,totalCount,...item})=>item);
 const tenantStores=new Map<string,string[]>();
 for(const row of rows){
  const tenantId=String(row.tenantId),storeIds=tenantStores.get(tenantId)??[];
  storeIds.push(String(row.storeId));tenantStores.set(tenantId,storeIds);
 }
 for(const [tenantId,storeIds] of tenantStores){
  await sequelize.query("SELECT commerce.record_marketplace_discovery_metrics(:tenantId,CAST(:storeIds AS uuid[]),'impression')",
   {replacements:{tenantId,storeIds}});
 }
 const enriched=items.map((item:any)=>({...item,
  deliveryServiceability:!item.deliveryEnabled?"not_offered":
   filters.postalCode?((item.servicePostalCodes??[]).includes(filters.postalCode)||
    (!!filters.city&&(item.serviceCities??[]).some((v:string)=>v.toLowerCase()===filters.city!.toLowerCase()))||
    item.postalCode===filters.postalCode?"configured_match":
    ((item.servicePostalCodes??[]).length===0&&(item.serviceCities??[]).length===0&&item.deliveryRadiusKm==null?"check_at_checkout":"not_configured_for_location")):
   (filters.latitude!==undefined&&item.distanceKm!=null&&item.deliveryRadiusKm!=null?
    (Number(item.distanceKm)<=Number(item.deliveryRadiusKm)?"within_radius":"outside_radius"):"check_at_checkout")}));
 return {items:enriched,page:{limit:filters.limit,offset:filters.offset,total,hasMore:filters.offset+filters.limit<total}};
}

export async function getMarketplaceStore(tenantSlug:string,storeSlug:string,storeCode:string){
 const result=await getMarketplaceStoreLegacy(tenantSlug,storeSlug,storeCode);
 const rows=await sequelize.query<any>(`SELECT tenant_id AS "tenantId",store_id AS "storeId"
  FROM commerce.marketplace_store_search_index WHERE tenant_slug=:tenantSlug AND storefront_slug=:storeSlug AND store_code=:storeCode`,
  {replacements:{tenantSlug,storeSlug,storeCode},type:QueryTypes.SELECT});
 if(rows.length)await sequelize.query("SELECT commerce.record_marketplace_discovery_metrics(:tenantId,CAST(:storeIds AS uuid[]),'click')",
  {replacements:{tenantId:rows[0].tenantId,storeIds:[rows[0].storeId]}});
 return result;
}

export async function getDiscoveryAnalytics(tenantId:string,storeId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT COALESCE(SUM(impressions),0)::text AS impressions,
   COALESCE(SUM(clicks),0)::text AS clicks,
   CASE WHEN SUM(impressions)=0 THEN 0 ELSE ROUND(SUM(clicks)::numeric/SUM(impressions)*100,2) END AS "clickThroughRate",
   MIN(metric_date) AS "firstMetricDate",MAX(metric_date) AS "lastMetricDate"
   FROM commerce.marketplace_discovery_daily_metrics
   WHERE tenant_id=:tenantId AND store_id=:storeId AND metric_date>=CURRENT_DATE-29`,
   {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  return {...rows[0],windowDays:30,rankingSignal:"cumulative_public_store_clicks"};
 });
}
