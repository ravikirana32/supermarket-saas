import {randomBytes,createHash,createHmac,randomInt,timingSafeEqual} from "node:crypto";
import {validateCarrierWebhookInput} from "./carrier-webhook-contract.js";
import {requiresRecipientProofForDeliveryCompletion} from "./delivery-completion-policy.js";
import {assessDeliveryOtpIssuePolicy,canMarkDeliveryOtpChallengeSent} from "./otp-issue-policy.js";
import {QueryTypes} from "sequelize";
import {isIP} from "node:net";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {calculateTaxMinor} from "../finance/calculations.js";
import {queueDeliveryNotificationInTransaction} from "./notification-service.js";
import {pointInDeliveryPolygon as pointInPolygon,validateDeliveryPolygonGeometry} from "./geometry.js";

const fail=(message:string,statusCode=409)=>Object.assign(new Error(message),{statusCode});
export const calculateDistanceKm=(a:number,b:number,c:number,d:number)=>{
 const rad=(v:number)=>v*Math.PI/180,lat1=rad(a),lat2=rad(c),dLat=rad(c-a),dLon=rad(d-b);
 const h=Math.sin(dLat/2)**2+Math.cos(lat1)*Math.cos(lat2)*Math.sin(dLon/2)**2;
 return 6371*2*Math.atan2(Math.sqrt(h),Math.sqrt(1-h));
};
export function pointInDeliveryPolygon(longitude:number,latitude:number,polygon:any):boolean{return pointInPolygon(longitude,latitude,polygon);}
export function matchDeliveryZone(address:{city:string;postalCode:string;stateCode?:string;latitude?:number|null;longitude?:number|null},zone:any){
 if(zone.state_code&&address.stateCode&&String(zone.state_code).toUpperCase()!==address.stateCode.toUpperCase())return {matches:false,distanceKm:null};
 const cityMatch=(zone.city_names??[]).some((x:string)=>x.trim().toLocaleLowerCase()===address.city.trim().toLocaleLowerCase());
 const postalMatch=(zone.postal_codes??[]).some((x:string)=>x.trim().toLocaleUpperCase()===address.postalCode.trim().toLocaleUpperCase());
 let distanceKm:number|null=null;
 if(zone.center_latitude!=null&&zone.center_longitude!=null&&address.latitude!=null&&address.longitude!=null)
  distanceKm=calculateDistanceKm(Number(zone.center_latitude),Number(zone.center_longitude),address.latitude,address.longitude);
 const radiusMatch=zone.radius_km!=null&&distanceKm!==null&&distanceKm<=Number(zone.radius_km);
 const polygon=zone.polygon_geojson??zone.polygonGeoJson??null;
 const polygonMatch=polygon!=null&&address.latitude!=null&&address.longitude!=null&&
  pointInDeliveryPolygon(address.longitude,address.latitude,polygon);
 return {matches:cityMatch||postalMatch||radiusMatch||polygonMatch,distanceKm};
}
export function calculateDeliveryFee(input:{baseFeeMinor:string|number;perKmFeeMinor:string|number;
 freeThresholdMinor:string|number|null;itemsSubtotalMinor:string;distanceKm:number|null}){
 const subtotal=BigInt(input.itemsSubtotalMinor);
 if(input.freeThresholdMinor!==null&&subtotal>=BigInt(input.freeThresholdMinor))return "0";
 if(BigInt(input.perKmFeeMinor)>0n&&input.distanceKm===null)throw fail("DELIVERY_DISTANCE_REQUIRED_FOR_FEE",422);
 return (BigInt(input.baseFeeMinor)+BigInt(input.perKmFeeMinor)*BigInt(input.distanceKm===null?0:Math.ceil(input.distanceKm))).toString();
}

export type DeliveryRouteStop={id:string;latitude:number;longitude:number};
export function optimizeDeliveryStops(start:{latitude:number;longitude:number},stops:DeliveryRouteStop[]){
 const remaining=[...stops],ordered:DeliveryRouteStop[]=[];let current=start,totalDistanceKm=0;
 while(remaining.length){let bestIndex=0,bestDistance=Number.POSITIVE_INFINITY;
  for(let i=0;i<remaining.length;i++){const stop=remaining[i],distance=calculateDistanceKm(current.latitude,current.longitude,stop.latitude,stop.longitude);
   if(distance<bestDistance){bestDistance=distance;bestIndex=i;}}
  const [next]=remaining.splice(bestIndex,1);totalDistanceKm+=bestDistance;ordered.push(next);current=next;}
 return {stops:ordered.map((stop,index)=>({...stop,sequence:index+1})),totalDistanceKm:Number(totalDistanceKm.toFixed(2)),method:"nearest-neighbour-great-circle"};
}


type RoadMatrix={distanceMeters:number[][];durationSeconds:number[][]};
async function loadRoadMatrix(points:Array<{latitude:number;longitude:number}>):Promise<{matrix:RoadMatrix|null;warning:string|null}>{
 const base=process.env.DELIVERY_ROUTING_PROVIDER_URL?.trim().replace(/\/$/,"");
 if(!base)return {matrix:null,warning:"ROUTING_PROVIDER_NOT_CONFIGURED"};
 if(points.length<2||points.length>100)return {matrix:null,warning:"ROUTING_PROVIDER_POINT_LIMIT"};
 try{
  const parsed=new URL(base);
  if(!["https:","http:"].includes(parsed.protocol)||(parsed.protocol==="http:"&&!["localhost","127.0.0.1","osrm"].includes(parsed.hostname)))
   return {matrix:null,warning:"ROUTING_PROVIDER_URL_MUST_USE_HTTPS"};
  const coordinates=points.map(p=>`${p.longitude.toFixed(7)},${p.latitude.toFixed(7)}`).join(";");
  const url=base+`/table/v1/driving/${coordinates}?annotations=distance,duration`;
  const response=await fetch(url,{headers:{accept:"application/json"},signal:AbortSignal.timeout(12000)});
  if(!response.ok)return {matrix:null,warning:"ROUTING_PROVIDER_HTTP_ERROR"};
  const payload:any=await response.json();
  if(payload.code!=="Ok"||!Array.isArray(payload.distances)||!Array.isArray(payload.durations)||
   payload.distances.length!==points.length||payload.durations.length!==points.length||
   payload.distances.some((row:any)=>!Array.isArray(row)||row.length!==points.length)||
   payload.durations.some((row:any)=>!Array.isArray(row)||row.length!==points.length))
   return {matrix:null,warning:"ROUTING_PROVIDER_MATRIX_INVALID"};
  return {matrix:{distanceMeters:payload.distances,durationSeconds:payload.durations},warning:null};
 }catch{return {matrix:null,warning:"ROUTING_PROVIDER_UNAVAILABLE"};}
}
function optimizeStopsWithRoadMatrix(stops:DeliveryRouteStop[],matrix:RoadMatrix){
 const remaining=stops.map((stop,index)=>({stop,index:index+1})),ordered:any[]=[];
 let current=0,totalDistance=0,totalDuration=0;
 while(remaining.length){
  let best=-1,bestDuration=Number.POSITIVE_INFINITY,bestDistance=Number.POSITIVE_INFINITY;
  for(let i=0;i<remaining.length;i++){
   const candidate=remaining[i],duration=matrix.durationSeconds[current]?.[candidate.index],distance=matrix.distanceMeters[current]?.[candidate.index];
   if(!Number.isFinite(duration)||!Number.isFinite(distance))continue;
   if(duration<bestDuration||(duration===bestDuration&&distance<bestDistance)){best=i;bestDuration=duration;bestDistance=distance;}
  }
  if(best<0)return null;
  const [next]=remaining.splice(best,1);totalDuration+=bestDuration;totalDistance+=bestDistance;
  ordered.push({...next.stop,sequence:ordered.length+1,legDistanceKm:Number((bestDistance/1000).toFixed(2)),legDurationSeconds:Math.round(bestDuration)});
  current=next.index;
 }
 return {stops:ordered,totalDistanceKm:Number((totalDistance/1000).toFixed(2)),totalDurationSeconds:Math.round(totalDuration),method:"osrm-road-duration"};
}
async function buildRoadAwareRoute(start:{latitude:number;longitude:number},stops:DeliveryRouteStop[]){
 const loaded=await loadRoadMatrix([start,...stops]);
 if(loaded.matrix){
  const optimized=optimizeStopsWithRoadMatrix(stops,loaded.matrix);
  if(optimized)return {...optimized,routingProvider:"configured-road-routing",routingWarning:null};
  return {...optimizeDeliveryStops(start,stops),totalDurationSeconds:null,routingProvider:"straight-line-fallback",routingWarning:"ROUTING_PROVIDER_UNREACHABLE_MATRIX"};
 }
 return {...optimizeDeliveryStops(start,stops),totalDurationSeconds:null,routingProvider:"straight-line-fallback",routingWarning:loaded.warning};
}

type Address={recipientName:string;phone:string;line1:string;line2?:string|null;locality?:string|null;city:string;district?:string|null;stateCode:string;postalCode:string;countryCode?:string;latitude?:number|null;longitude?:number|null};

export async function getDeliveryConfiguration(tenantId:string,storeId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const profiles=await sequelize.query<any>(`SELECT enabled,"base_fee_minor" AS "baseFeeMinor",
   per_km_fee_minor AS "perKmFeeMinor",free_delivery_threshold_minor AS "freeDeliveryThresholdMinor",
   delivery_tax_code_id AS "deliveryTaxCodeId",max_delivery_distance_km AS "maxDeliveryDistanceKm",slot_booking_required AS "slotBookingRequired",
   slot_duration_minutes AS "slotDurationMinutes",default_slot_capacity AS "defaultSlotCapacity",
   preparation_minutes AS "preparationMinutes",cod_enabled AS "codEnabled",weekly_slot_schedule AS "weeklySlotSchedule",slot_cutoff_minutes AS "slotCutoffMinutes",slot_generation_days AS "slotGenerationDays"
   FROM delivery.store_delivery_profiles WHERE tenant_id=:tenantId AND store_id=:storeId`,
   {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  const zones=await sequelize.query<any>(`SELECT id,name,state_code AS "stateCode",enabled,city_names AS "cityNames",postal_codes AS "postalCodes",
   center_latitude AS "centerLatitude",center_longitude AS "centerLongitude",radius_km AS "radiusKm",polygon_geojson AS "polygonGeoJson"
   FROM delivery.service_zones WHERE tenant_id=:tenantId AND store_id=:storeId ORDER BY name`,
   {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  return {profile:profiles[0]??null,zones};
 });
}
export async function saveDeliveryProfile(tenantId:string,storeId:string,input:{
 enabled:boolean;baseFeeMinor:string;perKmFeeMinor:string;freeDeliveryThresholdMinor:string|null;
 maxDeliveryDistanceKm:number|null;slotBookingRequired:boolean;slotDurationMinutes:number;
 defaultSlotCapacity:number;preparationMinutes:number;codEnabled:boolean;deliveryTaxCodeId?:string|null;weeklySlotSchedule?:any[];slotCutoffMinutes?:number;slotGenerationDays?:number;
}){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`INSERT INTO delivery.store_delivery_profiles
   (tenant_id,store_id,enabled,base_fee_minor,per_km_fee_minor,free_delivery_threshold_minor,max_delivery_distance_km,
    slot_booking_required,slot_duration_minutes,default_slot_capacity,preparation_minutes,cod_enabled,delivery_tax_code_id,weekly_slot_schedule,slot_cutoff_minutes,slot_generation_days)
   VALUES(:tenantId,:storeId,:enabled,:baseFee,:perKm,:freeThreshold,:maxDistance,:slotRequired,:slotDuration,:capacity,:prep,:cod,:taxCode,CAST(:schedule AS jsonb),:cutoff,:generationDays)
   ON CONFLICT(tenant_id,store_id) DO UPDATE SET enabled=EXCLUDED.enabled,base_fee_minor=EXCLUDED.base_fee_minor,
    per_km_fee_minor=EXCLUDED.per_km_fee_minor,free_delivery_threshold_minor=EXCLUDED.free_delivery_threshold_minor,
    max_delivery_distance_km=EXCLUDED.max_delivery_distance_km,slot_booking_required=EXCLUDED.slot_booking_required,
    slot_duration_minutes=EXCLUDED.slot_duration_minutes,default_slot_capacity=EXCLUDED.default_slot_capacity,
    preparation_minutes=EXCLUDED.preparation_minutes,cod_enabled=EXCLUDED.cod_enabled,
    delivery_tax_code_id=EXCLUDED.delivery_tax_code_id,weekly_slot_schedule=EXCLUDED.weekly_slot_schedule,slot_cutoff_minutes=EXCLUDED.slot_cutoff_minutes,slot_generation_days=EXCLUDED.slot_generation_days,updated_at=now()
   RETURNING *`,{replacements:{tenantId,storeId,enabled:input.enabled,baseFee:input.baseFeeMinor,perKm:input.perKmFeeMinor,
    freeThreshold:input.freeDeliveryThresholdMinor,maxDistance:input.maxDeliveryDistanceKm,slotRequired:input.slotBookingRequired,
    slotDuration:input.slotDurationMinutes,capacity:input.defaultSlotCapacity,prep:input.preparationMinutes,cod:input.codEnabled,
    taxCode:input.deliveryTaxCodeId??null,schedule:JSON.stringify(input.weeklySlotSchedule??[]),cutoff:input.slotCutoffMinutes??0,generationDays:input.slotGenerationDays??14},
    type:QueryTypes.SELECT,transaction:tx});
  return rows[0];
 });
}
export async function createServiceZone(tenantId:string,storeId:string,input:{
 name:string;stateCode:string|null;enabled:boolean;cityNames:string[];postalCodes:string[];centerLatitude:number|null;
 centerLongitude:number|null;radiusKm:number|null;polygonGeoJson?:any|null;
}){
 if(!input.cityNames.length&&!input.postalCodes.length&&input.radiusKm===null&&!input.polygonGeoJson)throw fail("DELIVERY_ZONE_REQUIRES_CITY_POSTAL_RADIUS_OR_POLYGON",400);
 if(input.polygonGeoJson){const geometryError=validateDeliveryPolygonGeometry(input.polygonGeoJson);if(geometryError)throw fail(geometryError,400);}
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`INSERT INTO delivery.service_zones
   (tenant_id,store_id,name,state_code,enabled,city_names,postal_codes,center_latitude,center_longitude,radius_km,polygon_geojson)
   VALUES(:tenantId,:storeId,:name,:stateCode,:enabled,:cities,:postals,:lat,:lon,:radius,CAST(:polygon AS jsonb)) RETURNING *`,
   {replacements:{tenantId,storeId,name:input.name,stateCode:input.stateCode,enabled:input.enabled,cities:input.cityNames,postals:input.postalCodes,
    lat:input.centerLatitude,lon:input.centerLongitude,radius:input.radiusKm,polygon:input.polygonGeoJson?JSON.stringify(input.polygonGeoJson):null},type:QueryTypes.SELECT,transaction:tx});
  return rows[0];
 });
}
export async function updateServiceZone(tenantId:string,storeId:string,zoneId:string,input:{
 name:string;stateCode:string|null;enabled:boolean;cityNames:string[];postalCodes:string[];
 centerLatitude:number|null;centerLongitude:number|null;radiusKm:number|null;polygonGeoJson?:any|null;
}){
 if(!input.cityNames.length&&!input.postalCodes.length&&input.radiusKm===null&&!input.polygonGeoJson)throw fail("DELIVERY_ZONE_REQUIRES_CITY_POSTAL_RADIUS_OR_POLYGON",400);
 if(input.polygonGeoJson){const geometryError=validateDeliveryPolygonGeometry(input.polygonGeoJson);if(geometryError)throw fail(geometryError,400);}
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`UPDATE delivery.service_zones SET name=:name,state_code=:stateCode,
   enabled=:enabled,city_names=:cities,postal_codes=:postals,center_latitude=:lat,center_longitude=:lon,
   radius_km=:radius,polygon_geojson=CAST(:polygon AS jsonb),updated_at=now() WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:zoneId RETURNING *`,
   {replacements:{tenantId,storeId,zoneId,name:input.name,stateCode:input.stateCode,enabled:input.enabled,
    cities:input.cityNames,postals:input.postalCodes,lat:input.centerLatitude,lon:input.centerLongitude,radius:input.radiusKm,polygon:input.polygonGeoJson?JSON.stringify(input.polygonGeoJson):null},
    type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("DELIVERY_ZONE_NOT_FOUND",404);
  return rows[0];
 });
}
export async function setServiceZoneEnabled(tenantId:string,storeId:string,zoneId:string,enabled:boolean){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`UPDATE delivery.service_zones SET enabled=:enabled,updated_at=now()
   WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:zoneId RETURNING id,enabled`,
   {replacements:{tenantId,storeId,zoneId,enabled},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("DELIVERY_ZONE_NOT_FOUND",404);
  return rows[0];
 });
}

export async function createDeliverySlots(tenantId:string,storeId:string,input:{
 startsAt:string;count:number;capacity?:number;durationMinutes?:number;
}){
 const start=new Date(input.startsAt);
 if(!Number.isFinite(start.getTime())||start.getTime()<=Date.now())throw fail("DELIVERY_SLOT_START_MUST_BE_FUTURE",400);
 return withTenantTransaction(tenantId,async tx=>{
  const profiles=await sequelize.query<any>(`SELECT slot_duration_minutes,default_slot_capacity,slot_cutoff_minutes
   FROM delivery.store_delivery_profiles WHERE tenant_id=:tenantId AND store_id=:storeId AND enabled=true`,
   {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  if(!profiles.length)throw fail("DELIVERY_PROFILE_NOT_ENABLED");
  const duration=input.durationMinutes??profiles[0].slot_duration_minutes;
  const capacity=input.capacity??profiles[0].default_slot_capacity;
  const rows=[];
  for(let i=0;i<input.count;i++){
   const from=new Date(start.getTime()+i*duration*60000),to=new Date(from.getTime()+duration*60000);
   const inserted=await sequelize.query<any>(`INSERT INTO delivery.delivery_slots(tenant_id,store_id,starts_at,ends_at,capacity)
    SELECT :tenantId,:storeId,:from,:to,:capacity FROM store.stores st WHERE st.tenant_id=:tenantId AND st.id=:storeId AND st.status='active'
     AND :from>now()+make_interval(mins=>:cutoff)
     AND NOT EXISTS(SELECT 1 FROM delivery.slot_blackout_dates b JOIN store.stores s ON s.id=b.store_id AND s.tenant_id=b.tenant_id
      WHERE b.tenant_id=:tenantId AND b.store_id=:storeId AND b.blackout_date=(:from AT TIME ZONE s.timezone)::date
       AND (b.starts_at IS NULL OR ((:from AT TIME ZONE s.timezone)::time<b.ends_at AND (:to AT TIME ZONE s.timezone)::time>b.starts_at)))
     AND NOT EXISTS(SELECT 1 FROM delivery.slot_special_hours sh JOIN store.stores s ON s.id=sh.store_id AND s.tenant_id=sh.tenant_id
      WHERE sh.tenant_id=:tenantId AND sh.store_id=:storeId AND sh.special_date=(:from AT TIME ZONE s.timezone)::date
       AND (sh.is_closed OR (:from AT TIME ZONE s.timezone)::time<sh.opens_at OR (:to AT TIME ZONE s.timezone)::time>sh.closes_at))
     AND NOT EXISTS(SELECT 1 FROM delivery.slot_recurring_holiday_templates h
      WHERE h.tenant_id=:tenantId AND h.store_id=:storeId AND h.active=true
       AND h.month=EXTRACT(MONTH FROM (:from AT TIME ZONE st.timezone)::date)::int
       AND ((h.rule_type='fixed_date' AND h.day=EXTRACT(DAY FROM (:from AT TIME ZONE st.timezone)::date)::int)
        OR (h.rule_type='nth_weekday' AND h.weekday=EXTRACT(DOW FROM (:from AT TIME ZONE st.timezone)::date)::int
         AND ((h.ordinal=-1 AND EXTRACT(MONTH FROM ((:from AT TIME ZONE st.timezone)::date+interval '7 days'))::int<>h.month)
          OR (h.ordinal>0 AND ((EXTRACT(DAY FROM (:from AT TIME ZONE st.timezone)::date)::int-1)/7+1)=h.ordinal))))
    ON CONFLICT(tenant_id,store_id,starts_at) DO NOTHING RETURNING id,starts_at AS "startsAt",ends_at AS "endsAt",capacity,reserved_count AS "reservedCount"`,
    {replacements:{tenantId,storeId,from:from.toISOString(),to:to.toISOString(),capacity,cutoff:Number(profiles[0].slot_cutoff_minutes??0)},type:QueryTypes.SELECT,transaction:tx});
   if(inserted[0])rows.push(inserted[0]);
  }
  return rows;
 });
}
export async function closeDeliverySlot(tenantId:string,storeId:string,slotId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`UPDATE delivery.delivery_slots SET status='closed',updated_at=now()
   WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:slotId
   RETURNING id,status,reserved_count AS "reservedCount"`,
   {replacements:{tenantId,storeId,slotId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("DELIVERY_SLOT_NOT_FOUND",404);
  return rows[0];
 });
}
export async function listStoreDrivers(tenantId:string,storeId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT u.id AS "userId",u.display_name AS "displayName",u.email,u.phone,
  COUNT(d.id) FILTER (WHERE d.status IN ('assigned','accepted','picked_up','in_transit'))::int AS "activeDeliveryCount",
  COUNT(d.id) FILTER (WHERE d.status IN ('queued','failed'))::int AS "availableQueueCount"
  FROM store.store_memberships sm JOIN identity.users u ON u.id=sm.user_id
  LEFT JOIN delivery.deliveries d ON d.tenant_id=sm.tenant_id AND d.store_id=sm.store_id AND d.assigned_driver_user_id=u.id
  WHERE sm.tenant_id=:tenantId AND sm.store_id=:storeId AND sm.status='active'
  GROUP BY u.id,u.display_name,u.email,u.phone ORDER BY "activeDeliveryCount",u.display_name`,
  {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx}));
}

export async function listAvailableDeliverySlots(tenantId:string,storeId:string,from:string,to:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id,starts_at AS "startsAt",ends_at AS "endsAt",
  capacity,reserved_count AS "reservedCount",capacity-reserved_count AS "remainingCapacity"
  FROM delivery.delivery_slots ds JOIN store.stores st ON st.id=ds.store_id AND st.tenant_id=ds.tenant_id WHERE ds.tenant_id=:tenantId AND ds.store_id=:storeId AND ds.status='open'
   AND ds.starts_at>=:from AND ds.starts_at<:to AND ds.starts_at>now()+make_interval(mins=>COALESCE((SELECT slot_cutoff_minutes FROM delivery.store_delivery_profiles WHERE tenant_id=:tenantId AND store_id=:storeId),0)) AND ds.reserved_count<ds.capacity
   AND NOT EXISTS(SELECT 1 FROM delivery.slot_blackout_dates b JOIN store.stores s ON s.id=b.store_id AND s.tenant_id=b.tenant_id
    WHERE b.tenant_id=ds.tenant_id AND b.store_id=ds.store_id AND b.blackout_date=(ds.starts_at AT TIME ZONE s.timezone)::date
     AND (b.starts_at IS NULL OR ((ds.starts_at AT TIME ZONE s.timezone)::time<b.ends_at AND (ds.ends_at AT TIME ZONE s.timezone)::time>b.starts_at)))
   AND NOT EXISTS(SELECT 1 FROM delivery.slot_special_hours sh JOIN store.stores ss ON ss.id=sh.store_id AND ss.tenant_id=sh.tenant_id
    WHERE sh.tenant_id=ds.tenant_id AND sh.store_id=ds.store_id AND sh.special_date=(ds.starts_at AT TIME ZONE st.timezone)::date
     AND (sh.is_closed OR (ds.starts_at AT TIME ZONE st.timezone)::time<sh.opens_at OR (ds.ends_at AT TIME ZONE st.timezone)::time>sh.closes_at))
   AND NOT EXISTS(SELECT 1 FROM delivery.slot_recurring_holiday_templates h
      WHERE h.tenant_id=:tenantId AND h.store_id=:storeId AND h.active=true
       AND h.month=EXTRACT(MONTH FROM (ds.starts_at AT TIME ZONE st.timezone)::date)::int
       AND ((h.rule_type='fixed_date' AND h.day=EXTRACT(DAY FROM (ds.starts_at AT TIME ZONE st.timezone)::date)::int)
        OR (h.rule_type='nth_weekday' AND h.weekday=EXTRACT(DOW FROM (ds.starts_at AT TIME ZONE st.timezone)::date)::int
         AND ((h.ordinal=-1 AND EXTRACT(MONTH FROM ((ds.starts_at AT TIME ZONE st.timezone)::date+interval '7 days'))::int<>h.month)
          OR (h.ordinal>0 AND ((EXTRACT(DAY FROM (ds.starts_at AT TIME ZONE st.timezone)::date)::int-1)/7+1)=h.ordinal))))
   ORDER BY ds.starts_at LIMIT 100`,
  {replacements:{tenantId,storeId,from,to},type:QueryTypes.SELECT,transaction:tx}));
}
export function validateDeliveryAddressForServiceability(address:Address){
 const city=String(address.city??"").trim(),state=String(address.stateCode??"").trim(),postal=String(address.postalCode??"").trim(),country=String(address.countryCode??"IN").trim().toUpperCase();
 if(city.length<2||city.length>100)throw fail("DELIVERY_ADDRESS_CITY_INVALID",422);
 if(!/^[A-Z0-9]{2,3}$/i.test(state))throw fail("DELIVERY_ADDRESS_STATE_CODE_INVALID",422);
 if(country==="IN"?!/^\\d{6}$/.test(postal):!/^[A-Z0-9][A-Z0-9 -]{1,10}[A-Z0-9]$/i.test(postal))throw fail("DELIVERY_ADDRESS_POSTAL_CODE_INVALID",422);
 const lat=address.latitude,lon=address.longitude;
 if((lat==null)!==(lon==null))throw fail("DELIVERY_ADDRESS_COORDINATES_INCOMPLETE",422);
 if(lat!=null&&(!Number.isFinite(lat)||lat < -90||lat>90))throw fail("DELIVERY_ADDRESS_LATITUDE_INVALID",422);
 if(lon!=null&&(!Number.isFinite(lon)||lon < -180||lon>180))throw fail("DELIVERY_ADDRESS_LONGITUDE_INVALID",422);
 return {city:city.replace(/\\s+/g," "),stateCode:state.toUpperCase(),postalCode:postal,countryCode:country};
}
export async function quoteDelivery(tenantId:string,storeId:string,address:Address,itemsSubtotalMinor:string,cod:boolean,slotId?:string|null){
 validateDeliveryAddressForServiceability(address);
 return withTenantTransaction(tenantId,async tx=>{
  const profiles=await sequelize.query<any>(`SELECT p.*,a.state_code AS store_state
   FROM delivery.store_delivery_profiles p
   LEFT JOIN LATERAL(SELECT state_code FROM store.store_addresses
    WHERE tenant_id=p.tenant_id AND store_id=p.store_id AND address_type='registered' ORDER BY created_at LIMIT 1)a ON true
   WHERE p.tenant_id=:tenantId AND p.store_id=:storeId FOR SHARE OF p`,
   {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  if(!profiles.length||!profiles[0].enabled)throw fail("DELIVERY_SERVICE_NOT_CONFIGURED",409);
  const p=profiles[0];
  if(cod&&!p.cod_enabled)throw fail("DELIVERY_COD_NOT_AVAILABLE",409);
  if(p.slot_booking_required&&!slotId)throw fail("DELIVERY_SLOT_REQUIRED",400);
  let slotWindow:any=null;
  if(slotId){
   const slots=await sequelize.query<any>(`SELECT id,starts_at,ends_at FROM delivery.delivery_slots ds JOIN store.stores st ON st.id=ds.store_id AND st.tenant_id=ds.tenant_id WHERE ds.tenant_id=:tenantId
    AND ds.store_id=:storeId AND ds.id=:slotId AND ds.status='open' AND ds.starts_at>now() AND ds.reserved_count<ds.capacity
    AND NOT EXISTS(SELECT 1 FROM delivery.slot_blackout_dates b JOIN store.stores s ON s.id=b.store_id AND s.tenant_id=b.tenant_id
     WHERE b.tenant_id=ds.tenant_id AND b.store_id=ds.store_id AND b.blackout_date=(ds.starts_at AT TIME ZONE s.timezone)::date
      AND (b.starts_at IS NULL OR ((ds.starts_at AT TIME ZONE s.timezone)::time<b.ends_at AND (ds.ends_at AT TIME ZONE s.timezone)::time>b.starts_at)))
     AND NOT EXISTS(SELECT 1 FROM delivery.slot_special_hours sh JOIN store.stores ss ON ss.id=sh.store_id AND ss.tenant_id=sh.tenant_id
      WHERE sh.tenant_id=ds.tenant_id AND sh.store_id=ds.store_id AND sh.special_date=(ds.starts_at AT TIME ZONE st.timezone)::date
       AND (sh.is_closed OR (ds.starts_at AT TIME ZONE st.timezone)::time<sh.opens_at OR (ds.ends_at AT TIME ZONE st.timezone)::time>sh.closes_at))
      AND NOT EXISTS(SELECT 1 FROM delivery.slot_recurring_holiday_templates h
      WHERE h.tenant_id=:tenantId AND h.store_id=:storeId AND h.active=true
       AND h.month=EXTRACT(MONTH FROM (ds.starts_at AT TIME ZONE st.timezone)::date)::int
       AND ((h.rule_type='fixed_date' AND h.day=EXTRACT(DAY FROM (ds.starts_at AT TIME ZONE st.timezone)::date)::int)
        OR (h.rule_type='nth_weekday' AND h.weekday=EXTRACT(DOW FROM (ds.starts_at AT TIME ZONE st.timezone)::date)::int
         AND ((h.ordinal=-1 AND EXTRACT(MONTH FROM ((ds.starts_at AT TIME ZONE st.timezone)::date+interval '7 days'))::int<>h.month)
          OR (h.ordinal>0 AND ((EXTRACT(DAY FROM (ds.starts_at AT TIME ZONE st.timezone)::date)::int-1)/7+1)=h.ordinal))))))`,
    {replacements:{tenantId,storeId,slotId},type:QueryTypes.SELECT,transaction:tx});
   if(!slots.length)throw fail("DELIVERY_SLOT_UNAVAILABLE",409);
   slotWindow={startsAt:slots[0].starts_at,endsAt:slots[0].ends_at};
   const minTime=Date.now()+Math.max(Number(p.preparation_minutes),Number(p.slot_cutoff_minutes??0))*60000;
   if(new Date(slots[0].starts_at).getTime()<minTime)throw fail("DELIVERY_SLOT_BEFORE_PREPARATION_TIME",409);
  }
  const zones=await sequelize.query<any>(`SELECT * FROM delivery.service_zones WHERE tenant_id=:tenantId
   AND store_id=:storeId AND enabled=true`,
   {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  if(!zones.length)throw fail("DELIVERY_SERVICE_ZONE_NOT_CONFIGURED",409);
  let match:any=null,dist:number|null=null;
  for(const z of zones){
   const candidate=matchDeliveryZone(address,z);
   if(candidate.matches){match=z;dist=candidate.distanceKm;break;}
  }
  if(!match)throw fail("DELIVERY_ADDRESS_OUTSIDE_SERVICE_AREA",422);
  if(p.max_delivery_distance_km!==null&&dist===null)throw fail("DELIVERY_DISTANCE_REQUIRED_FOR_MAX_DISTANCE",422);
  if(p.max_delivery_distance_km!==null&&dist!==null&&dist>Number(p.max_delivery_distance_km))
   throw fail("DELIVERY_ADDRESS_OUTSIDE_MAX_DISTANCE",422);
  const fee=calculateDeliveryFee({baseFeeMinor:p.base_fee_minor,perKmFeeMinor:p.per_km_fee_minor,
   freeThresholdMinor:p.free_delivery_threshold_minor,itemsSubtotalMinor,distanceKm:dist});
  let deliveryTaxMinor="0",deliveryTaxableMinor=fee;
  let returnTax={deliveryCgstMinor:"0",deliverySgstMinor:"0",deliveryIgstMinor:"0",deliveryCessMinor:"0"};
  if(BigInt(fee)>0n){
   if(!p.delivery_tax_code_id)throw fail("DELIVERY_TAX_CODE_REQUIRED",409);
   const taxRows=await sequelize.query<any>(`SELECT tc.supply_type,r.cgst_bps,r.sgst_bps,r.igst_bps,r.cess_bps
    FROM pricing.tax_codes tc LEFT JOIN LATERAL(SELECT * FROM pricing.tax_rates
     WHERE tenant_id=tc.tenant_id AND tax_code_id=tc.id AND state_code=:state
      AND effective_from<=CURRENT_DATE AND (effective_to IS NULL OR effective_to>=CURRENT_DATE)
     ORDER BY effective_from DESC LIMIT 1)r ON true
    WHERE tc.tenant_id=:tenantId AND tc.id=:taxCode AND tc.is_active=true`,
    {replacements:{tenantId,taxCode:p.delivery_tax_code_id,state:address.stateCode},type:QueryTypes.SELECT,transaction:tx});
   if(!taxRows.length||taxRows[0].supply_type!=="services")throw fail("DELIVERY_TAX_CODE_MUST_BE_ACTIVE_SERVICE",409);
   const tr=taxRows[0];
   if(!p.store_state)throw fail("STORE_REGISTERED_STATE_REQUIRED_FOR_DELIVERY_TAX",409);
   const interstate=String(p.store_state)!==String(address.stateCode);
   const cgst=interstate?0:Number(tr.cgst_bps??0),sgst=interstate?0:Number(tr.sgst_bps??0);
   const igst=interstate?Number(tr.igst_bps??0):0,cess=Number(tr.cess_bps??0);
   const deliveryCgstMinor=calculateTaxMinor(fee,cgst),deliverySgstMinor=calculateTaxMinor(fee,sgst);
   const deliveryIgstMinor=calculateTaxMinor(fee,igst),deliveryCessMinor=calculateTaxMinor(fee,cess);
   deliveryTaxMinor=(BigInt(deliveryCgstMinor)+BigInt(deliverySgstMinor)+BigInt(deliveryIgstMinor)+BigInt(deliveryCessMinor)).toString();
   if(BigInt(deliveryTaxMinor)<=0n)throw fail("DELIVERY_TAX_RATE_NOT_CONFIGURED_FOR_DESTINATION",409);
   returnTax={deliveryCgstMinor,deliverySgstMinor,deliveryIgstMinor,deliveryCessMinor};
  }
  return {feeMinor:fee,deliveryTaxableMinor,deliveryTaxMinor,...returnTax,distanceKm:dist===null?null:Number(dist.toFixed(2)),zoneId:match.id,
   slotId:slotId??null,slotStartsAt:slotWindow?.startsAt??null,slotEndsAt:slotWindow?.endsAt??null,
   slotBookingRequired:p.slot_booking_required===true,codEnabled:p.cod_enabled===true};
 });
}
function eventType(status:string){return `delivery_${status}`;}
export async function reserveDeliveryInTransaction(tx:any,tenantId:string,storeId:string,orderId:string,address:Address,
 quote:{feeMinor:string;deliveryTaxableMinor?:string;deliveryTaxMinor?:string;deliveryCgstMinor?:string;deliverySgstMinor?:string;
 deliveryIgstMinor?:string;deliveryCessMinor?:string;distanceKm:number|null;slotId:string|null},actorUserId:string){
 let slot:any=null;
 if(quote.slotId){
  const slots=await sequelize.query<any>(`UPDATE delivery.delivery_slots SET reserved_count=reserved_count+1,updated_at=now()
   WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:slotId AND status='open' AND starts_at>now()
    AND reserved_count<capacity RETURNING id`,
   {replacements:{tenantId,storeId,slotId:quote.slotId},type:QueryTypes.SELECT,transaction:tx});
  if(!slots.length)throw fail("DELIVERY_SLOT_CAPACITY_EXHAUSTED",409);
  slot=slots[0].id;
 }
 const trackingCode=randomBytes(24).toString("base64url");
 const rows=await sequelize.query<any>(`INSERT INTO delivery.deliveries
  (tenant_id,store_id,order_id,slot_id,tracking_code,delivery_fee_minor,delivery_taxable_minor,delivery_tax_minor,
   delivery_cgst_minor,delivery_sgst_minor,delivery_igst_minor,delivery_cess_minor,
   distance_km,recipient_name,recipient_phone,address_snapshot)
  VALUES(:tenantId,:storeId,:orderId,:slotId,:tracking,:fee,:taxable,:tax,:cgst,:sgst,:igst,:cess,
   :distance,:name,:phone,CAST(:address AS jsonb))
  RETURNING id,status,tracking_code AS "trackingCode",delivery_fee_minor AS "deliveryFeeMinor",distance_km AS "distanceKm"`,
  {replacements:{tenantId,storeId,orderId,slotId:slot,tracking:trackingCode,fee:quote.feeMinor,
   taxable:quote.deliveryTaxableMinor??quote.feeMinor,tax:quote.deliveryTaxMinor??"0",
   cgst:quote.deliveryCgstMinor??"0",sgst:quote.deliverySgstMinor??"0",igst:quote.deliveryIgstMinor??"0",
   cess:quote.deliveryCessMinor??"0",distance:quote.distanceKm,
   name:address.recipientName,phone:address.phone,address:JSON.stringify(address)},type:QueryTypes.SELECT,transaction:tx});
 await sequelize.query(`INSERT INTO delivery.delivery_events(tenant_id,delivery_id,event_type,to_status,actor_user_id,note)
  VALUES(:tenantId,:id,'delivery_queued','queued',:actor,'Delivery created at checkout')`,
  {replacements:{tenantId,id:rows[0].id,actor:actorUserId},transaction:tx});
 return rows[0];
}

export async function cancelDeliveryInTransaction(tx:any,tenantId:string,orderId:string,actorUserId:string){
 const rows=await sequelize.query<any>(`SELECT id,status,slot_id,external_carrier_run_id FROM delivery.deliveries
  WHERE tenant_id=:tenantId AND order_id=:orderId FOR UPDATE`,
  {replacements:{tenantId,orderId},type:QueryTypes.SELECT,transaction:tx});
 if(!rows.length)return;
 const d=rows[0];
 if(d.external_carrier_run_id)throw fail("DELIVERY_MANAGED_BY_MARKETPLACE_CARRIER",409);
 if(d.status==="cancelled")return;
 if(!["queued","assigned","accepted"].includes(d.status))throw fail("DELIVERY_ALREADY_DISPATCHED_CANNOT_CANCEL",409);
 if(d.slot_id){
  await sequelize.query(`UPDATE delivery.delivery_slots SET reserved_count=GREATEST(0,reserved_count-1),updated_at=now()
   WHERE tenant_id=:tenantId AND id=:slotId`,
   {replacements:{tenantId,slotId:d.slot_id},transaction:tx});
 }
 await sequelize.query(`UPDATE delivery.deliveries SET status='cancelled',updated_at=now()
  WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,id:d.id},transaction:tx});
 const eventRows=await sequelize.query<any>(`INSERT INTO delivery.delivery_events(tenant_id,delivery_id,event_type,from_status,to_status,actor_user_id)
  VALUES(:tenantId,:id,'delivery_cancelled',:from,'cancelled',:actor) RETURNING id`,
  {replacements:{tenantId,id:d.id,from:d.status,actor:actorUserId},type:QueryTypes.SELECT,transaction:tx});
 await queueDeliveryNotificationInTransaction(tx,tenantId,d.id,`cancelled:${eventRows[0].id}`,{
  title:"Delivery cancelled",body:"Your delivery has been cancelled.",status:"cancelled"});
}

export async function listStoreDeliveries(tenantId:string,storeId:string,status?:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT d.id,d.order_id AS "orderId",o.order_number AS "orderNumber",
  d.status,d.tracking_code AS "trackingCode",d.delivery_fee_minor AS "deliveryFeeMinor",d.recipient_name AS "recipientName",
  d.recipient_phone AS "recipientPhone",d.assigned_driver_user_id AS "driverUserId",d.created_at AS "createdAt",
  d.delivered_at AS "deliveredAt",d.slot_id AS "slotId",d.external_carrier_status AS "externalCarrierStatus",d.external_carrier_tracking_code AS "externalCarrierTrackingCode",d.external_carrier_updated_at AS "externalCarrierUpdatedAt"
  FROM delivery.deliveries d JOIN commerce.orders o ON o.id=d.order_id AND o.tenant_id=d.tenant_id
  WHERE d.tenant_id=:tenantId AND d.store_id=:storeId AND (:status IS NULL OR d.status=:status)
  ORDER BY d.created_at DESC LIMIT 200`,
  {replacements:{tenantId,storeId,status:status??null},type:QueryTypes.SELECT,transaction:tx}));
}

export async function getDeliveryRoutePlan(tenantId:string,storeId:string,deliveryIds:string[],start:{latitude:number;longitude:number}){
 if(!deliveryIds.length||deliveryIds.length>100)throw fail("DELIVERY_ROUTE_STOP_COUNT_INVALID",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT id,status,address_snapshot AS address
   FROM delivery.deliveries WHERE tenant_id=:tenantId AND store_id=:storeId AND id IN (:deliveryIds)
    AND status IN ('queued','assigned','accepted') ORDER BY created_at FOR UPDATE`,
   {replacements:{tenantId,storeId,deliveryIds},type:QueryTypes.SELECT,transaction:tx});
  if(rows.length!==new Set(deliveryIds).size)throw fail("DELIVERY_ROUTE_CONTAINS_UNKNOWN_OR_INELIGIBLE_STOP",409);
  const stops=rows.map(row=>{
   const address=typeof row.address==="string"?JSON.parse(row.address):row.address;
   const latitude=Number(address?.latitude??address?.coordinates?.latitude);
   const longitude=Number(address?.longitude??address?.coordinates?.longitude);
   if(!Number.isFinite(latitude)||latitude < -90||latitude > 90||!Number.isFinite(longitude)||longitude < -180||longitude > 180)
    throw fail("DELIVERY_ROUTE_STOP_MISSING_VALID_GPS_COORDINATES",422);
   return {id:row.id,latitude,longitude,status:row.status};
  });
  const optimized=await buildRoadAwareRoute(start,stops);
  return {...optimized,storeId,stopCount:stops.length,generatedAt:new Date().toISOString(),isPreview:true};
 });
}

export async function assignDeliveryDriver(tenantId:string,storeId:string,deliveryId:string,driverUserId:string,actorUserId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const member=await sequelize.query<any>(`SELECT 1 FROM store.store_memberships WHERE tenant_id=:tenantId
   AND store_id=:storeId AND user_id=:driver AND status='active'`,
   {replacements:{tenantId,storeId,driver:driverUserId},type:QueryTypes.SELECT,transaction:tx});
  if(!member.length)throw fail("DELIVERY_DRIVER_NOT_ACTIVE_STORE_MEMBER",403);
  const rows=await sequelize.query<any>(`SELECT id,status,external_carrier_run_id AS \"externalCarrierRunId\" FROM delivery.deliveries WHERE tenant_id=:tenantId
   AND store_id=:storeId AND id=:deliveryId FOR UPDATE`,
   {replacements:{tenantId,storeId,deliveryId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("DELIVERY_NOT_FOUND",404);
  if(rows[0].externalCarrierRunId)throw fail("DELIVERY_RESERVED_FOR_MARKETPLACE_CARRIER",409);
  if(!["queued","assigned","failed"].includes(rows[0].status))throw fail("DELIVERY_CANNOT_BE_REASSIGNED_IN_CURRENT_STATUS");
  const schedule=await sequelize.query<any>(`SELECT EXISTS(SELECT 1 FROM delivery.driver_availability_windows WHERE tenant_id=:tenantId AND store_id=:storeId AND driver_user_id=:driver) AS "hasSchedule",
   EXISTS(SELECT 1 FROM delivery.driver_availability_windows WHERE tenant_id=:tenantId AND store_id=:storeId AND driver_user_id=:driver AND status='available' AND starts_at<=:scheduledAt AND ends_at>:scheduledAt) AS available`,
   {replacements:{tenantId,storeId,driver:driverUserId,scheduledAt:rows[0].scheduled_start??new Date()},type:QueryTypes.SELECT,transaction:tx});
  if(schedule[0]?.hasSchedule&&!schedule[0]?.available)throw fail("DELIVERY_DRIVER_NOT_AVAILABLE_FOR_SCHEDULED_WINDOW",409);
  const exception=await sequelize.query<any>(`SELECT id FROM delivery.driver_shift_exceptions WHERE tenant_id=:tenantId AND store_id=:storeId
   AND driver_user_id=:driver AND status='active' AND starts_at<=:scheduledAt AND ends_at>:scheduledAt LIMIT 1`,
   {replacements:{tenantId,storeId,driver:driverUserId,scheduledAt:rows[0].scheduled_start??new Date()},type:QueryTypes.SELECT,transaction:tx});
  if(exception.length)throw fail("DELIVERY_DRIVER_HAS_ACTIVE_SHIFT_EXCEPTION",409);
  await sequelize.query(`UPDATE delivery.deliveries SET assigned_driver_user_id=:driver,assigned_at=now(),status='assigned',failure_reason=NULL,updated_at=now()
   WHERE tenant_id=:tenantId AND id=:deliveryId`,
   {replacements:{tenantId,driver:driverUserId,deliveryId},transaction:tx});
  const eventRows=await sequelize.query<any>(`INSERT INTO delivery.delivery_events(tenant_id,delivery_id,event_type,from_status,to_status,actor_user_id)
   VALUES(:tenantId,:deliveryId,'driver_assigned',:from,'assigned',:actor) RETURNING id`,
   {replacements:{tenantId,deliveryId,from:rows[0].status,actor:actorUserId},type:QueryTypes.SELECT,transaction:tx});
  await queueDeliveryNotificationInTransaction(tx,tenantId,deliveryId,`assignment:${eventRows[0].id}`,{
   title:"Driver assigned",body:"A driver has been assigned to your delivery.",status:"assigned"});
  return {id:deliveryId,status:"assigned",driverUserId};
 });
}
const transitions:Record<string,string[]>={queued:["cancelled"],assigned:["accepted","cancelled"],accepted:["picked_up","cancelled"],
 picked_up:["in_transit","failed","returned"],in_transit:["delivered","failed","returned"],failed:["assigned","returned"]};
export async function transitionDelivery(tenantId:string,deliveryId:string,actorUserId:string,
 status:"accepted"|"picked_up"|"in_transit"|"delivered"|"failed"|"returned"|"cancelled",note?:string|null,driverOnly=false,storeId?:string|null){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT * FROM delivery.deliveries WHERE tenant_id=:tenantId AND id=:deliveryId
   AND (:storeId IS NULL OR store_id=:storeId) FOR UPDATE`,
   {replacements:{tenantId,deliveryId,storeId:storeId??null},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("DELIVERY_NOT_FOUND",404);
  const d=rows[0];
  if(driverOnly&&d.assigned_driver_user_id!==actorUserId)throw fail("DELIVERY_NOT_ASSIGNED_TO_DRIVER",403);
  if(requiresRecipientProofForDeliveryCompletion(status))throw fail("DELIVERY_PROOF_REQUIRED",409);
  if(!transitions[d.status]?.includes(status))throw fail("INVALID_DELIVERY_STATUS_TRANSITION");
  if(["picked_up","in_transit","delivered"].includes(status)){
   const orders=await sequelize.query<any>(`SELECT status FROM commerce.orders WHERE tenant_id=:tenantId AND id=:orderId`,
    {replacements:{tenantId,orderId:d.order_id},type:QueryTypes.SELECT,transaction:tx});
   if(!orders.length||orders[0].status!=="out_for_delivery")throw fail("STORE_MUST_MARK_ORDER_OUT_FOR_DELIVERY_FIRST",409);
  }
  if(status==="cancelled"&&d.slot_id){
   await sequelize.query(`UPDATE delivery.delivery_slots SET reserved_count=GREATEST(0,reserved_count-1),updated_at=now()
    WHERE tenant_id=:tenantId AND id=:slotId`,
    {replacements:{tenantId,slotId:d.slot_id},transaction:tx});
  }
  await sequelize.query(`UPDATE delivery.deliveries SET status=:status,
   delivered_at=CASE WHEN :status='delivered' THEN now() ELSE delivered_at END,
   failure_reason=CASE WHEN :status='failed' THEN :note ELSE failure_reason END,updated_at=now()
   WHERE tenant_id=:tenantId AND id=:deliveryId`,
   {replacements:{tenantId,deliveryId,status,note:note??null},transaction:tx});
  const eventRows=await sequelize.query<any>(`INSERT INTO delivery.delivery_events(tenant_id,delivery_id,event_type,from_status,to_status,note,actor_user_id)
   VALUES(:tenantId,:deliveryId,:event,:from,:status,:note,:actor) RETURNING id`,
   {replacements:{tenantId,deliveryId,event:eventType(status),from:d.status,status,note:note??null,actor:actorUserId},type:QueryTypes.SELECT,transaction:tx});
  await queueDeliveryNotificationInTransaction(tx,tenantId,deliveryId,`status:${eventRows[0].id}`,{
   title:"Delivery update",body:`Your delivery is now ${status.replaceAll("_"," ")}.`,status,note:note??null});
  return {id:deliveryId,status};
 });
}
export async function applyExternalCarrierNativeStatus(tenantId:string,storeId:string,deliveryId:string,actorUserId:string,status:"picked_up"|"in_transit",note?:string|null){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT d.id,d.order_id AS "orderId",d.status,d.external_carrier_run_id AS "carrierRunId",d.external_carrier_status AS "carrierStatus",d.external_carrier_updated_at AS "carrierUpdatedAt",d.external_carrier_tracking_code AS "trackingCode"
   FROM delivery.deliveries d WHERE d.tenant_id=:tenantId AND d.store_id=:storeId AND d.id=:deliveryId FOR UPDATE`,
   {replacements:{tenantId,storeId,deliveryId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("DELIVERY_NOT_FOUND",404);
  const d=rows[0];
  if(!d.carrierRunId||!d.carrierStatus||!d.trackingCode)throw fail("EXTERNAL_CARRIER_DISPATCH_NOT_LINKED",409);
  const supported=status==="picked_up"?["picked_up","in_transit","awaiting_recipient_proof"]:["in_transit","awaiting_recipient_proof"];
  if(!supported.includes(d.carrierStatus))throw fail("EXTERNAL_CARRIER_STATUS_NOT_READY_FOR_NATIVE_TRANSITION",409);
  const prior=await sequelize.query<any>(`SELECT id,from_status AS "fromStatus",to_status AS "toStatus",applied_at AS "appliedAt"
   FROM delivery.external_carrier_native_transitions WHERE tenant_id=:tenantId AND delivery_id=:deliveryId AND native_status=:status`,
   {replacements:{tenantId,deliveryId,status},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length)return {...prior[0],deliveryId,status:prior[0].toStatus,duplicate:true};
  const order=await sequelize.query<any>("SELECT status FROM commerce.orders WHERE tenant_id=:tenantId AND id=:orderId FOR UPDATE",
   {replacements:{tenantId,orderId:d.orderId},type:QueryTypes.SELECT,transaction:tx});
  if(!order.length||order[0].status!=="out_for_delivery")throw fail("STORE_MUST_MARK_ORDER_OUT_FOR_DELIVERY_FIRST",409);
  const allowed=status==="picked_up"?["queued","assigned","accepted"]:["picked_up"];
  if(!allowed.includes(d.status))throw fail("EXTERNAL_CARRIER_NATIVE_TRANSITION_NOT_ALLOWED",409);
  const updated=await sequelize.query<any>(`UPDATE delivery.deliveries SET status=:status,updated_at=now()
   WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:deliveryId AND status=:fromStatus
   RETURNING id,status`,
   {replacements:{tenantId,storeId,deliveryId,status,fromStatus:d.status},type:QueryTypes.SELECT,transaction:tx});
  if(!updated.length)throw fail("DELIVERY_STATUS_CHANGED_RETRY",409);
  const audit=await sequelize.query<any>(`INSERT INTO delivery.external_carrier_native_transitions
   (tenant_id,delivery_id,carrier_run_id,native_status,from_status,to_status,carrier_status,carrier_tracking_code,carrier_occurred_at,actor_user_id,note)
   VALUES(:tenantId,:deliveryId,:carrierRunId,:status,:fromStatus,:status,:carrierStatus,:trackingCode,:carrierOccurredAt,:actor,:note)
   ON CONFLICT(tenant_id,delivery_id,native_status) DO NOTHING
   RETURNING id,from_status AS "fromStatus",to_status AS "toStatus",applied_at AS "appliedAt"`,
   {replacements:{tenantId,deliveryId,carrierRunId:d.carrierRunId,status,fromStatus:d.status,carrierStatus:d.carrierStatus,trackingCode:d.trackingCode,carrierOccurredAt:d.carrierUpdatedAt,actor:actorUserId,note:note?.trim()||null},type:QueryTypes.SELECT,transaction:tx});
  if(!audit.length)throw fail("EXTERNAL_CARRIER_NATIVE_TRANSITION_ALREADY_APPLIED",409);
  const event=await sequelize.query<any>(`INSERT INTO delivery.delivery_events(tenant_id,delivery_id,event_type,from_status,to_status,note,actor_user_id)
   VALUES(:tenantId,:deliveryId,'external_carrier_native_transition',:fromStatus,:status,:note,:actor) RETURNING id`,
   {replacements:{tenantId,deliveryId,fromStatus:d.status,status,note:(note?.trim()||"Store confirmed carrier hand-off: "+d.trackingCode).slice(0,500),actor:actorUserId},type:QueryTypes.SELECT,transaction:tx});
  await queueDeliveryNotificationInTransaction(tx,tenantId,deliveryId,"external-carrier-native:"+event[0].id,{
   title:"Delivery update",body:"Your delivery is now "+status.replaceAll("_"," ")+".",status,note:note?.trim()||null});
  return {id:audit[0].id,deliveryId,status,fromStatus:d.status,carrierStatus:d.carrierStatus,trackingCode:d.trackingCode,appliedAt:audit[0].appliedAt,duplicate:false};
 });
}

export async function getCustomerDelivery(tenantId:string,userId:string,orderId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT d.id,d.status,d.tracking_code AS "trackingCode",d.delivery_fee_minor AS "deliveryFeeMinor",
   d.distance_km AS "distanceKm",d.recipient_name AS "recipientName",d.created_at AS "createdAt",
   d.delivered_at AS "deliveredAt",d.external_carrier_status AS "externalCarrierStatus",d.external_carrier_tracking_code AS "externalCarrierTrackingCode",d.external_carrier_updated_at AS "externalCarrierUpdatedAt",s.name AS "storeName",o.order_number AS "orderNumber"
   FROM delivery.deliveries d JOIN commerce.orders o ON o.id=d.order_id AND o.tenant_id=d.tenant_id
   JOIN commerce.customers c ON c.id=o.customer_id AND c.tenant_id=o.tenant_id
   JOIN store.stores s ON s.id=d.store_id AND s.tenant_id=d.tenant_id
   WHERE d.tenant_id=:tenantId AND o.id=:orderId AND c.user_id=:userId`,
   {replacements:{tenantId,orderId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("DELIVERY_NOT_FOUND",404);
  const events=await sequelize.query<any>(`SELECT event_type,to_status,note,occurred_at AS "occurredAt"
   FROM delivery.delivery_events WHERE tenant_id=:tenantId AND delivery_id=:id ORDER BY occurred_at`,
   {replacements:{tenantId,id:rows[0].id},type:QueryTypes.SELECT,transaction:tx});
  return {...rows[0],events};
 });
}
export async function getDriverDeliveries(tenantId:string,userId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT d.id,d.order_id AS "orderId",o.order_number AS "orderNumber",
  d.status,d.tracking_code AS "trackingCode",d.recipient_name AS "recipientName",d.recipient_phone AS "recipientPhone",
  d.address_snapshot AS address,d.created_at AS "createdAt"
  FROM delivery.deliveries d JOIN commerce.orders o ON o.id=d.order_id AND o.tenant_id=d.tenant_id
  WHERE d.tenant_id=:tenantId AND d.assigned_driver_user_id=:userId AND d.status IN ('assigned','accepted','picked_up','in_transit')
  ORDER BY d.created_at`,{replacements:{tenantId,userId},type:QueryTypes.SELECT,transaction:tx}));
}

export function parseDeliveryPhotoDataUrl(v:string){const m=/^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(v);if(!m)throw fail("DELIVERY_PHOTO_INVALID_FORMAT",400);const bytes=Buffer.from(m[2],"base64");if(!bytes.length||bytes.length>614400)throw fail("DELIVERY_PHOTO_SIZE_LIMIT_EXCEEDED",413);return {mimeType:m[1]==="jpeg"?"image/jpeg":"image/png",bytes};}
export function mapCarrierDeliveryStatus(s:string):string|null{const m:Record<string,string>={accepted:"accepted",picked_up:"picked_up",collected:"picked_up",in_transit:"in_transit",out_for_delivery:"in_transit",delivered:"delivered",failed:"failed",delivery_failed:"failed",returned:"returned",return_to_origin:"returned"};return m[s.trim().toLowerCase()]??null;}
export async function recordDriverLocation(t:string,u:string,d:string,i:{latitude:number;longitude:number;accuracyMeters?:number|null;recordedAt?:string;clientEventKey?:string}){
 if(i.clientEventKey&&!/^[A-Za-z0-9:._-]{1,120}$/.test(i.clientEventKey))throw fail("DELIVERY_LOCATION_EVENT_KEY_INVALID",400);
 return withTenantTransaction(t,async tx=>{
  const r=await sequelize.query<any>("SELECT status FROM delivery.deliveries WHERE tenant_id=:t AND id=:d AND assigned_driver_user_id=:u FOR UPDATE",{replacements:{t,d,u},type:QueryTypes.SELECT,transaction:tx});
  if(!r.length)throw fail("DELIVERY_NOT_ASSIGNED_TO_DRIVER",403);if(!["accepted","picked_up","in_transit"].includes(r[0].status))throw fail("DELIVERY_LOCATION_NOT_ALLOWED_IN_CURRENT_STATUS",409);
  const when=i.recordedAt?new Date(i.recordedAt):new Date();if(!Number.isFinite(when.getTime())||when.getTime()>Date.now()+300000||when.getTime()<Date.now()-86400000)throw fail("DELIVERY_LOCATION_TIMESTAMP_OUT_OF_RANGE",400);
  if(i.clientEventKey){const old=await sequelize.query<any>("SELECT id,latitude::text,longitude::text,recorded_at AS \"recordedAt\" FROM delivery.delivery_location_events WHERE tenant_id=:t AND delivery_id=:d AND client_event_key=:key",{replacements:{t,d,key:i.clientEventKey},type:QueryTypes.SELECT,transaction:tx});if(old.length){if(Number(old[0].latitude)!==Number(i.latitude.toFixed(7))||Number(old[0].longitude)!==Number(i.longitude.toFixed(7))||new Date(old[0].recordedAt).getTime()!==when.getTime())throw fail("DELIVERY_LOCATION_EVENT_KEY_CONFLICT",409);return {...old[0],duplicate:true};}}
  const x=await sequelize.query<any>("INSERT INTO delivery.delivery_location_events(tenant_id,delivery_id,driver_user_id,latitude,longitude,accuracy_meters,recorded_at,client_event_key) VALUES(:t,:d,:u,:lat,:lon,:acc,:when,:key) ON CONFLICT(tenant_id,delivery_id,client_event_key) WHERE client_event_key IS NOT NULL DO NOTHING RETURNING id,recorded_at AS \"recordedAt\"",{replacements:{t,d,u,lat:Number(i.latitude.toFixed(7)),lon:Number(i.longitude.toFixed(7)),acc:i.accuracyMeters==null?null:Number(i.accuracyMeters.toFixed(2)),when:when.toISOString(),key:i.clientEventKey??null},type:QueryTypes.SELECT,transaction:tx});
  if(x.length)return x[0];
  const prior=await sequelize.query<any>("SELECT id,recorded_at AS \"recordedAt\" FROM delivery.delivery_location_events WHERE tenant_id=:t AND delivery_id=:d AND client_event_key=:key",{replacements:{t,d,key:i.clientEventKey},type:QueryTypes.SELECT,transaction:tx});
  if(!prior.length)throw fail("DELIVERY_LOCATION_EVENT_PERSISTENCE_FAILED",500);return {...prior[0],duplicate:true};
 });
}
export async function issueDeliveryProofOtp(t:string,u:string,d:string){
 const deliveries=await withTenantTransaction(t,tx=>sequelize.query<any>("SELECT recipient_phone,status FROM delivery.deliveries WHERE tenant_id=:t AND id=:d AND assigned_driver_user_id=:u FOR UPDATE",{replacements:{t,d,u},type:QueryTypes.SELECT,transaction:tx}));
 if(!deliveries.length)throw fail("DELIVERY_NOT_ASSIGNED_TO_DRIVER",403);if(deliveries[0].status!=="in_transit")throw fail("DELIVERY_MUST_BE_IN_TRANSIT_FOR_OTP",409);
 let phone=String(deliveries[0].recipient_phone??"").trim();if(phone.length<7)throw fail("DELIVERY_RECIPIENT_PHONE_MISSING",422);
 let cfg:any={};try{cfg=JSON.parse(process.env.DELIVERY_OTP_SMS_ADAPTER_JSON??"{}");}catch{throw fail("DELIVERY_OTP_SMS_CONFIGURATION_INVALID",503);}
 const adapter=cfg[t],hashSecret=process.env.DELIVERY_OTP_HASH_SECRET;if(!hashSecret)throw fail("DELIVERY_OTP_HASH_SECRET_NOT_CONFIGURED",503);
 if(!adapter?.endpoint||!adapter?.apiKey||!String(adapter.endpoint).startsWith("https://"))throw fail("DELIVERY_OTP_SMS_PROVIDER_NOT_CONFIGURED",503);
 const code=String(randomInt(0,1000000)).padStart(6,"0"),digest=createHmac("sha256",hashSecret).update(t+":"+d+":"+code).digest("hex");
 const challenge=await withTenantTransaction(t,async tx=>{
  const current=await sequelize.query<any>("SELECT recipient_phone,status FROM delivery.deliveries WHERE tenant_id=:t AND id=:d AND assigned_driver_user_id=:u FOR UPDATE",{replacements:{t,d,u},type:QueryTypes.SELECT,transaction:tx});
  if(!current.length)throw fail("DELIVERY_NOT_ASSIGNED_TO_DRIVER",403);
  if(current[0].status!=="in_transit")throw fail("DELIVERY_MUST_BE_IN_TRANSIT_FOR_OTP",409);
  phone=String(current[0].recipient_phone??"").trim();if(phone.length<7)throw fail("DELIVERY_RECIPIENT_PHONE_MISSING",422);
  const quota=await sequelize.query<any>("SELECT count(*)::int AS issue_count,EXTRACT(EPOCH FROM (now()-max(created_at)))::int AS seconds_since_last FROM delivery.delivery_proof_challenges WHERE tenant_id=:t AND delivery_id=:d AND driver_user_id=:u AND created_at>=now()-interval '1 hour'",{replacements:{t,d,u},type:QueryTypes.SELECT,transaction:tx});
  const decision=assessDeliveryOtpIssuePolicy(Number(quota[0]?.issue_count??0),quota[0]?.seconds_since_last==null?null:Number(quota[0].seconds_since_last));
  if(decision==="hourly_limit")throw fail("DELIVERY_OTP_ISSUE_LIMIT_EXCEEDED",429);
  if(decision==="cooldown")throw fail("DELIVERY_OTP_RESEND_TOO_SOON",429);
  await sequelize.query("UPDATE delivery.delivery_proof_challenges SET status='expired',updated_at=now() WHERE tenant_id=:t AND delivery_id=:d AND status IN ('sent','sending','locked')",{replacements:{t,d},transaction:tx});
  const rows=await sequelize.query<any>("INSERT INTO delivery.delivery_proof_challenges(tenant_id,delivery_id,driver_user_id,recipient_phone,code_hash,status,expires_at) VALUES(:t,:d,:u,:phone,:hash,'sending',now()+interval '5 minutes') RETURNING id",{replacements:{t,d,u,phone,hash:digest},type:QueryTypes.SELECT,transaction:tx});
  return rows[0].id;
});
 try{const response=await fetch(adapter.endpoint,{method:"POST",headers:{"content-type":"application/json","authorization":"Bearer "+adapter.apiKey},body:JSON.stringify({to:phone,template:"delivery-proof-otp",variables:{code,minutes:5}}),signal:AbortSignal.timeout(10000)});if(!response.ok)throw new Error("SMS_PROVIDER_HTTP_"+response.status);}
 catch{await withTenantTransaction(t,tx=>sequelize.query("UPDATE delivery.delivery_proof_challenges SET status='failed',updated_at=now() WHERE tenant_id=:t AND id=:id AND status='sending'",{replacements:{t,id:challenge},transaction:tx}));throw fail("DELIVERY_OTP_SEND_FAILED",502);}
 const marked=await withTenantTransaction(t,async tx=>{
  const current=await sequelize.query<any>("SELECT status FROM delivery.delivery_proof_challenges WHERE tenant_id=:t AND id=:id FOR UPDATE",{replacements:{t,id:challenge},type:QueryTypes.SELECT,transaction:tx});
  if(!current.length||!canMarkDeliveryOtpChallengeSent(String(current[0].status)))return [];
  return sequelize.query<any>("UPDATE delivery.delivery_proof_challenges SET status='sent',sent_at=now(),updated_at=now() WHERE tenant_id=:t AND id=:id AND status='sending' RETURNING id",{replacements:{t,id:challenge},type:QueryTypes.SELECT,transaction:tx});
 });
 if(!marked.length)throw fail("DELIVERY_OTP_CHALLENGE_SUPERSEDED",409);
 return {challengeId:challenge,expiresInSeconds:300,recipientPhoneMasked:phone.replace(/.(?=.{4})/g,"*")};
}
export async function submitDeliveryProof(t:string,u:string,d:string,i:{recipientName:string;signatureText:string;otpCode:string;photoDataUrl?:string|null}){
 const photo=i.photoDataUrl?parseDeliveryPhotoDataUrl(i.photoDataUrl):null,hashSecret=process.env.DELIVERY_OTP_HASH_SECRET;if(!hashSecret)throw fail("DELIVERY_OTP_HASH_SECRET_NOT_CONFIGURED",503);
 const result=await withTenantTransaction(t,async tx=>{
  const r=await sequelize.query<any>("SELECT order_id,status,external_carrier_run_id AS \"parentRunId\",external_carrier_parent_user_id AS \"parentUserId\",external_carrier_parent_leg_id AS \"parentLegId\" FROM delivery.deliveries WHERE tenant_id=:t AND id=:d AND assigned_driver_user_id=:u FOR UPDATE",{replacements:{t,d,u},type:QueryTypes.SELECT,transaction:tx});
  if(!r.length)throw fail("DELIVERY_NOT_ASSIGNED_TO_DRIVER",403);if(r[0].status!=="in_transit")throw fail("DELIVERY_MUST_BE_IN_TRANSIT_FOR_PROOF",409);
  const c=await sequelize.query<any>("SELECT id,code_hash,attempt_count,status FROM delivery.delivery_proof_challenges WHERE tenant_id=:t AND delivery_id=:d AND driver_user_id=:u AND status IN ('sent','locked') AND expires_at>now() ORDER BY sent_at DESC LIMIT 1 FOR UPDATE",{replacements:{t,d,u},type:QueryTypes.SELECT,transaction:tx});
  if(!c.length)return {error:"DELIVERY_OTP_REQUIRED_OR_EXPIRED"};if(c[0].status==="locked"||c[0].attempt_count>=5)return {error:"DELIVERY_OTP_ATTEMPTS_EXCEEDED"};
  const digest=createHmac("sha256",hashSecret).update(t+":"+d+":"+i.otpCode).digest("hex");
  const expected=Buffer.from(String(c[0].code_hash).trim(),"hex"),provided=Buffer.from(digest,"hex");if(expected.length!==provided.length||!timingSafeEqual(expected,provided)){await sequelize.query("UPDATE delivery.delivery_proof_challenges SET attempt_count=attempt_count+1,status=CASE WHEN attempt_count+1>=5 THEN 'locked' ELSE status END,updated_at=now() WHERE tenant_id=:t AND id=:id",{replacements:{t,id:c[0].id},transaction:tx});return {error:"DELIVERY_OTP_INVALID"};}
  const o=await sequelize.query<any>("SELECT status FROM commerce.orders WHERE tenant_id=:t AND id=:o",{replacements:{t,o:r[0].order_id},type:QueryTypes.SELECT,transaction:tx});if(!o.length||o[0].status!=="out_for_delivery")throw fail("STORE_MUST_MARK_ORDER_OUT_FOR_DELIVERY_FIRST",409);
  await sequelize.query("UPDATE delivery.delivery_proof_challenges SET status='consumed',consumed_at=now(),updated_at=now() WHERE tenant_id=:t AND id=:id",{replacements:{t,id:c[0].id},transaction:tx});
  await sequelize.query("INSERT INTO delivery.delivery_proofs(tenant_id,delivery_id,driver_user_id,recipient_name,signature_text,photo_mime,photo_bytes) VALUES(:t,:d,:u,:r,:s,:m,:b)",{replacements:{t,d,u,r:i.recipientName.trim(),s:i.signatureText.trim(),m:photo?.mimeType??null,b:photo?.bytes??null},transaction:tx});
  await sequelize.query("UPDATE delivery.deliveries SET status='delivered',delivered_at=now(),updated_at=now() WHERE tenant_id=:t AND id=:d",{replacements:{t,d},transaction:tx});
  await sequelize.query("INSERT INTO delivery.delivery_events(tenant_id,delivery_id,event_type,from_status,to_status,note,actor_user_id) VALUES(:t,:d,'delivery_proof_submitted','in_transit','delivered','OTP-verified proof of delivery captured',:u)",{replacements:{t,d,u},transaction:tx});
  let parentDeliverySync:any=null;
  if(r[0].parentRunId&&r[0].parentUserId&&r[0].parentLegId){
   await sequelize.query("SELECT set_config('app.user_id',:parentUserId,true)",{replacements:{parentUserId:r[0].parentUserId},transaction:tx});
   const parentLeg=await sequelize.query<any>(\`SELECT id,run_id AS "runId",parent_order_id AS "parentOrderId",leg_status AS "legStatus" FROM marketplace.parent_order_delivery_legs
    WHERE id=:parentLegId AND run_id=:runId AND user_id=:parentUserId AND tenant_id=:tenantId AND delivery_id=:deliveryId FOR UPDATE\`,
    {replacements:{parentLegId:r[0].parentLegId,runId:r[0].parentRunId,parentUserId:r[0].parentUserId,tenantId:t,deliveryId:d},type:QueryTypes.SELECT,transaction:tx});
   if(!parentLeg.length)throw fail("MARKETPLACE_PARENT_DELIVERY_LEG_LINK_INVALID",409);
   if(parentLeg[0].legStatus!=="delivered"){
    await sequelize.query(\`UPDATE marketplace.parent_order_delivery_legs SET leg_status='delivered',carrier_status='recipient_proof_confirmed',capacity_reservation_status=CASE WHEN pickup_slot_id IS NULL THEN 'not_required' ELSE 'consumed' END,proof_confirmed_at=now(),proof_confirmed_by=:driverUserId,updated_at=now()
     WHERE id=:parentLegId AND run_id=:runId AND user_id=:parentUserId\`,
     {replacements:{driverUserId:u,parentLegId:r[0].parentLegId,runId:r[0].parentRunId,parentUserId:r[0].parentUserId},transaction:tx});
    const totals=await sequelize.query<any>(\`SELECT COUNT(*)::int AS total,COUNT(*) FILTER(WHERE leg_status='delivered')::int AS delivered,COUNT(*) FILTER(WHERE leg_status='attention_required')::int AS attention,COUNT(*) FILTER(WHERE leg_status='awaiting_recipient_proof')::int AS proofPending,COUNT(*) FILTER(WHERE leg_status IN ('picked_up','in_transit'))::int AS moving
     FROM marketplace.parent_order_delivery_legs WHERE run_id=:runId AND user_id=:parentUserId\`,
     {replacements:{runId:r[0].parentRunId,parentUserId:r[0].parentUserId},type:QueryTypes.SELECT,transaction:tx});
    const total=totals[0],runStatus=total.delivered===total.total?"delivered":total.attention>0||total.proofPending>0?"attention_required":total.moving>0?"in_transit":"dispatched";
    await sequelize.query("UPDATE marketplace.parent_order_delivery_runs SET status=:status,last_error=CASE WHEN :status='delivered' THEN NULL ELSE last_error END,updated_at=now() WHERE id=:runId AND user_id=:parentUserId",
     {replacements:{status:runStatus,runId:r[0].parentRunId,parentUserId:r[0].parentUserId},transaction:tx});
    await sequelize.query("INSERT INTO marketplace.parent_order_delivery_run_events(run_id,parent_order_id,user_id,event_type,metadata) VALUES(:runId,:parentOrderId,:parentUserId,'recipient_proof_confirmed',CAST(:metadata AS jsonb))",
     {replacements:{runId:r[0].parentRunId,parentOrderId:parentLeg[0].parentOrderId,parentUserId:r[0].parentUserId,metadata:JSON.stringify({parentLegId:r[0].parentLegId,tenantId:t,deliveryId:d,driverUserId:u,proofMethod:"otp_signature_photo",runStatus})},transaction:tx});
    parentDeliverySync={runId:r[0].parentRunId,legId:r[0].parentLegId,status:"delivered",runStatus};
   }else parentDeliverySync={runId:r[0].parentRunId,legId:r[0].parentLegId,status:"delivered",duplicate:true};
  }
  return {deliveryId:d,status:"delivered",photoIncluded:Boolean(photo),otpVerified:true,parentDeliverySync};
 });
 if("error" in result)throw fail(result.error,400);return result;
}
export async function getCustomerDeliveryProofPhoto(t:string,u:string,o:string){return withTenantTransaction(t,async tx=>{const r=await sequelize.query<any>(`SELECT p.photo_mime AS "mimeType",p.photo_bytes AS bytes FROM delivery.delivery_proofs p JOIN delivery.deliveries d ON d.id=p.delivery_id AND d.tenant_id=p.tenant_id JOIN commerce.orders o ON o.id=d.order_id AND o.tenant_id=d.tenant_id JOIN commerce.customers c ON c.id=o.customer_id AND c.tenant_id=o.tenant_id WHERE p.tenant_id=:t AND o.id=:o AND c.user_id=:u AND p.photo_bytes IS NOT NULL`,{replacements:{t,u,o},type:QueryTypes.SELECT,transaction:tx});if(!r.length)throw fail("DELIVERY_PROOF_PHOTO_NOT_FOUND",404);return r[0];});}
export async function applyCarrierDeliveryWebhook(t:string,c:string,i:{eventId:string;trackingCode:string;status:string;note?:string|null}){const validation=validateCarrierWebhookInput(i);if(validation!=="valid")throw fail(validation==="INVALID_EVENT_ID"?"CARRIER_EVENT_ID_INVALID":"CARRIER_WEBHOOK_PAYLOAD_INVALID",400);const hash=createHash("sha256").update(JSON.stringify(i)).digest("hex");return withTenantTransaction(t,async tx=>{await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",{replacements:{key:"carrier-webhook:"+t+":"+c+":"+i.eventId},transaction:tx});const old=await sequelize.query<any>(`SELECT payload_hash AS hash,outcome FROM delivery.carrier_webhook_events WHERE tenant_id=:t AND carrier_code=:c AND event_id=:e`,{replacements:{t,c,e:i.eventId},type:QueryTypes.SELECT,transaction:tx});if(old.length){if(old[0].hash!==hash)throw fail("CARRIER_EVENT_ID_PAYLOAD_CONFLICT",409);return {duplicate:true,outcome:old[0].outcome};}const exchangeOld=await sequelize.query<any>(`SELECT payload_hash AS hash,outcome FROM commerce.order_exchange_replacement_fulfilment_events WHERE tenant_id=:t AND carrier_code=:c AND event_id=:e`,{replacements:{t,c,e:i.eventId},type:QueryTypes.SELECT,transaction:tx});if(exchangeOld.length){if(exchangeOld[0].hash!==hash)throw fail("CARRIER_EVENT_ID_PAYLOAD_CONFLICT",409);return {duplicate:true,outcome:exchangeOld[0].outcome};}const r=await sequelize.query<any>(`SELECT id,status FROM delivery.deliveries WHERE tenant_id=:t AND tracking_code=:tracking FOR UPDATE`,{replacements:{t,tracking:i.trackingCode},type:QueryTypes.SELECT,transaction:tx});if(!r.length){const ex=await sequelize.query<any>(`SELECT id,status FROM commerce.order_exchange_replacement_fulfilments WHERE tenant_id=:t AND carrier_code=:c AND tracking_code=:tracking FOR UPDATE`,{replacements:{t,c,tracking:i.trackingCode},type:QueryTypes.SELECT,transaction:tx});if(!ex.length)throw fail("CARRIER_TRACKING_CODE_NOT_FOUND",404);const next=mapCarrierDeliveryStatus(i.status),current=ex[0].status,allowed:Record<string,string[]>={shipped:["accepted","picked_up","in_transit","failed","returned"],in_transit:["delivered","failed","returned"],awaiting_recipient_proof:["delivered","failed","returned"],failed:["returned"]};let outcome="ignored_unknown_status";if(next){if(current===next)outcome="duplicate_status";else if(!allowed[current]?.includes(next))throw fail("CARRIER_STATUS_TRANSITION_NOT_ALLOWED",409);else{const target=next==="delivered"?"awaiting_recipient_proof":next==="picked_up"?"in_transit":next==="accepted"?"shipped":next;await sequelize.query(`UPDATE commerce.order_exchange_replacement_fulfilments SET status=:target,carrier_status=:carrierStatus,delivered_at=CASE WHEN :next='delivered' THEN delivered_at ELSE delivered_at END,failure_reason=CASE WHEN :next='failed' THEN :note ELSE failure_reason END,updated_at=now() WHERE tenant_id=:t AND id=:id`,{replacements:{t,target,carrierStatus:next,next,note:i.note??null,id:ex[0].id},transaction:tx});outcome=next==="delivered"?"awaiting_recipient_proof":"applied";} }await sequelize.query(`INSERT INTO commerce.order_exchange_replacement_fulfilment_events(tenant_id,fulfilment_id,event_type,from_status,to_status,carrier_code,tracking_code,event_id,payload_hash,outcome,note) VALUES(:t,:id,'carrier_status_update',:from,:to,:c,:tracking,:e,:h,:o,:note)`,{replacements:{t,id:ex[0].id,from:current,to:next??current,c,e:i.eventId,h:hash,o:outcome,note:i.note??null},transaction:tx});return {duplicate:false,outcome,fulfilmentId:ex[0].id};}const next=mapCarrierDeliveryStatus(i.status),current=r[0].status,allowed:Record<string,string[]>={queued:["accepted","failed"],assigned:["accepted","failed"],accepted:["picked_up","failed"],picked_up:["in_transit","failed","returned"],in_transit:["delivered","failed","returned"],failed:["returned"]};let outcome="ignored_unknown_status";if(next){if(current===next)outcome="duplicate_status";else if(requiresRecipientProofForDeliveryCompletion(next))outcome="awaiting_recipient_proof";else if(!allowed[current]?.includes(next))throw fail("CARRIER_STATUS_TRANSITION_NOT_ALLOWED",409);else{await sequelize.query(`UPDATE delivery.deliveries SET status=:s,delivered_at=CASE WHEN :s='delivered' THEN now() ELSE delivered_at END,failure_reason=CASE WHEN :s='failed' THEN :note ELSE failure_reason END,updated_at=now() WHERE tenant_id=:t AND id=:id`,{replacements:{t,s:next,note:i.note??null,id:r[0].id},transaction:tx});const eventRows=await sequelize.query<any>(`INSERT INTO delivery.delivery_events(tenant_id,delivery_id,event_type,from_status,to_status,note) VALUES(:t,:id,'carrier_status_update',:from,:to,:note) RETURNING id`,{replacements:{t,id:r[0].id,from:current,to:next,note:i.note??null},type:QueryTypes.SELECT,transaction:tx});await queueDeliveryNotificationInTransaction(tx,t,r[0].id,'carrier:'+eventRows[0].id,{title:'Delivery update',body:'Carrier update: '+next.replaceAll('_',' ')+'.',status:next,note:i.note??null});outcome='applied';}}await sequelize.query(`INSERT INTO delivery.carrier_webhook_events(tenant_id,carrier_code,event_id,payload_hash,delivery_id,outcome) VALUES(:t,:c,:e,:h,:d,:o)`,{replacements:{t,c,e:i.eventId,h:hash,d:r[0].id,o:outcome},transaction:tx});return {duplicate:false,outcome,deliveryId:r[0].id};});}
export async function getDeliveryLabelData(t:string,s:string,d:string){return withTenantTransaction(t,async tx=>{const r=await sequelize.query<any>(`SELECT d.tracking_code AS "trackingCode",d.recipient_name AS "recipientName",d.recipient_phone AS "recipientPhone",d.address_snapshot AS address,o.order_number AS "orderNumber",st.name AS "storeName" FROM delivery.deliveries d JOIN commerce.orders o ON o.id=d.order_id AND o.tenant_id=d.tenant_id JOIN store.stores st ON st.id=d.store_id AND st.tenant_id=d.tenant_id WHERE d.tenant_id=:t AND d.store_id=:s AND d.id=:d`,{replacements:{t,s,d},type:QueryTypes.SELECT,transaction:tx});if(!r.length)throw fail("DELIVERY_NOT_FOUND",404);return r[0];});}

export async function listDriverAvailability(tenantId:string,storeId:string,from:string,to:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT w.id,w.driver_user_id AS "driverUserId",u.display_name AS "driverName",u.email,
  w.starts_at AS "startsAt",w.ends_at AS "endsAt",w.status,w.note,w.created_at AS "createdAt"
  FROM delivery.driver_availability_windows w JOIN store.store_memberships sm
   ON sm.tenant_id=w.tenant_id AND sm.store_id=w.store_id AND sm.user_id=w.driver_user_id AND sm.status='active'
  JOIN identity.users u ON u.id=w.driver_user_id
  WHERE w.tenant_id=:tenantId AND w.store_id=:storeId AND w.starts_at<:to AND w.ends_at>:from
  ORDER BY w.starts_at,u.display_name LIMIT 500`,
  {replacements:{tenantId,storeId,from,to},type:QueryTypes.SELECT,transaction:tx}));
}
export async function createDriverAvailability(tenantId:string,storeId:string,driverUserId:string,input:{
 startsAt:string;endsAt:string;status:"available"|"unavailable";note?:string|null;actorUserId:string}){
 const start=new Date(input.startsAt),end=new Date(input.endsAt);
 if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||start.getTime()<=Date.now()||end<=start)throw fail("DRIVER_AVAILABILITY_WINDOW_INVALID",400);
 if(end.getTime()-start.getTime()>86400000)throw fail("DRIVER_AVAILABILITY_WINDOW_EXCEEDS_24_HOURS",400);
 return withTenantTransaction(tenantId,async tx=>{
  const members=await sequelize.query<any>(`SELECT 1 FROM store.store_memberships WHERE tenant_id=:tenantId AND store_id=:storeId AND user_id=:driverUserId AND status='active' FOR UPDATE`,
   {replacements:{tenantId,storeId,driverUserId},type:QueryTypes.SELECT,transaction:tx});
  if(!members.length)throw fail("DELIVERY_DRIVER_NOT_ACTIVE_STORE_MEMBER",403);
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",{replacements:{key:`driver-availability:${tenantId}:${storeId}:${driverUserId}`},transaction:tx});
  const overlap=await sequelize.query<any>(`SELECT id FROM delivery.driver_availability_windows WHERE tenant_id=:tenantId AND store_id=:storeId AND driver_user_id=:driverUserId AND starts_at<:endsAt AND ends_at>:startsAt LIMIT 1 FOR UPDATE`,
   {replacements:{tenantId,storeId,driverUserId,startsAt:start.toISOString(),endsAt:end.toISOString()},type:QueryTypes.SELECT,transaction:tx});
  if(overlap.length)throw fail("DRIVER_AVAILABILITY_WINDOW_OVERLAP",409);
  const rows=await sequelize.query<any>(`INSERT INTO delivery.driver_availability_windows(tenant_id,store_id,driver_user_id,starts_at,ends_at,status,note,created_by)
   VALUES(:tenantId,:storeId,:driverUserId,:startsAt,:endsAt,:status,:note,:actor)
   RETURNING id,driver_user_id AS "driverUserId",starts_at AS "startsAt",ends_at AS "endsAt",status,note`,
   {replacements:{tenantId,storeId,driverUserId,startsAt:start.toISOString(),endsAt:end.toISOString(),status:input.status,note:input.note?.trim()||null,actor:input.actorUserId},type:QueryTypes.SELECT,transaction:tx});
  return rows[0];
 });
}
export async function setDriverAvailabilityStatus(tenantId:string,storeId:string,windowId:string,status:"available"|"unavailable"){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`UPDATE delivery.driver_availability_windows SET status=:status,updated_at=now()
   WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:windowId
   RETURNING id,status,starts_at AS "startsAt",ends_at AS "endsAt"`,
   {replacements:{tenantId,storeId,windowId,status},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("DRIVER_AVAILABILITY_WINDOW_NOT_FOUND",404);
  return rows[0];
 });
}

export async function buildDeliveryDispatchPlan(tenantId:string,storeId:string,deliveryIds:string[],start:{latitude:number;longitude:number}){
 if(!deliveryIds.length||deliveryIds.length>100||new Set(deliveryIds).size!==deliveryIds.length)throw fail("DELIVERY_DISPATCH_PLAN_STOP_COUNT_INVALID",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT d.id,d.status,d.address_snapshot AS address,d.slot_id,
   sl.starts_at AS "scheduledAt",o.order_number AS "orderNumber"
   FROM delivery.deliveries d JOIN commerce.orders o ON o.id=d.order_id AND o.tenant_id=d.tenant_id
   LEFT JOIN delivery.delivery_slots sl ON sl.id=d.slot_id AND sl.tenant_id=d.tenant_id
   WHERE d.tenant_id=:tenantId AND d.store_id=:storeId AND d.id IN (:deliveryIds)
    AND d.status IN ('queued','assigned','failed') ORDER BY d.created_at,d.id`,
   {replacements:{tenantId,storeId,deliveryIds},type:QueryTypes.SELECT,transaction:tx});
  if(rows.length!==deliveryIds.length)throw fail("DELIVERY_DISPATCH_PLAN_CONTAINS_UNKNOWN_OR_INELIGIBLE_STOP",409);
  const drivers=await sequelize.query<any>(`SELECT u.id AS "driverUserId",u.display_name AS "driverName",u.email,
   COUNT(d.id) FILTER(WHERE d.status IN ('assigned','accepted','picked_up','in_transit'))::int AS "activeDeliveryCount"
   FROM store.store_memberships sm JOIN identity.users u ON u.id=sm.user_id
   LEFT JOIN delivery.deliveries d ON d.tenant_id=sm.tenant_id AND d.store_id=sm.store_id AND d.assigned_driver_user_id=u.id
   WHERE sm.tenant_id=:tenantId AND sm.store_id=:storeId AND sm.status='active'
   GROUP BY u.id,u.display_name,u.email ORDER BY "activeDeliveryCount",u.display_name`,
   {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  if(!drivers.length)throw fail("DELIVERY_DISPATCH_NO_ACTIVE_DRIVERS",409);
  const scheduleRows=await sequelize.query<any>(`SELECT driver_user_id AS "driverUserId",starts_at AS "startsAt",
   ends_at AS "endsAt",status FROM delivery.driver_availability_windows
   WHERE tenant_id=:tenantId AND store_id=:storeId AND starts_at<:maxTime AND ends_at>:minTime`,
   {replacements:{tenantId,storeId,minTime:new Date(Math.min(...rows.map(r=>new Date(r.scheduledAt??Date.now()).getTime()))-86400000),
    maxTime:new Date(Math.max(...rows.map(r=>new Date(r.scheduledAt??Date.now()).getTime()))+86400000)},
    type:QueryTypes.SELECT,transaction:tx});
  const scheduleDrivers=await sequelize.query<any>(`SELECT DISTINCT driver_user_id AS "driverUserId" FROM delivery.driver_availability_windows
  WHERE tenant_id=:tenantId AND store_id=:storeId`,
  {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  const configuredSchedules=new Set<string>(scheduleDrivers.map(r=>r.driverUserId));
  const scheduleMap=new Map<string,any[]>();
  for(const window of scheduleRows){const list=scheduleMap.get(window.driverUserId)??[];list.push(window);scheduleMap.set(window.driverUserId,list);}
  const stops=rows.map(row=>{
   const address=typeof row.address==="string"?JSON.parse(row.address):row.address;
   const latitude=Number(address?.latitude??address?.coordinates?.latitude),longitude=Number(address?.longitude??address?.coordinates?.longitude);
   if(!Number.isFinite(latitude)||latitude < -90||latitude > 90||!Number.isFinite(longitude)||longitude < -180||longitude > 180)
    throw fail("DELIVERY_DISPATCH_STOP_MISSING_VALID_GPS_COORDINATES",422);
   return {id:row.id,orderNumber:row.orderNumber,status:row.status,latitude,longitude,scheduledAt:row.scheduledAt??new Date()};
  });
  const buckets=new Map<string,any[]>(),lastStop=new Map<string,{latitude:number;longitude:number}>();
  const driverById=new Map(drivers.map(d=>[d.driverUserId,d]));
  const projected=new Map(drivers.map(d=>[d.driverUserId,Number(d.activeDeliveryCount??0)]));
  const globalRoadRoute=await buildRoadAwareRoute(start,stops);
  const ordered=globalRoadRoute.stops.map((stop:any)=>stops.find(s=>s.id===stop.id)!).filter(Boolean);
  for(const stop of ordered){
   const eligible=drivers.filter(driver=>{
    const windows=scheduleMap.get(driver.driverUserId)??[];
    if(!configuredSchedules.has(driver.driverUserId))return true;
    return windows.some(w=>w.status==="available"&&new Date(w.startsAt)<=new Date(stop.scheduledAt)&&new Date(w.endsAt)>new Date(stop.scheduledAt));
   });
   if(!eligible.length)throw fail("DELIVERY_DISPATCH_NO_AVAILABLE_DRIVER_FOR_STOP",409);
   eligible.sort((a,b)=>{
    const load=(projected.get(a.driverUserId)??0)-(projected.get(b.driverUserId)??0);
    if(load)return load;
    const ap=lastStop.get(a.driverUserId)??start,bp=lastStop.get(b.driverUserId)??start;
    return calculateDistanceKm(ap.latitude,ap.longitude,stop.latitude,stop.longitude)-
     calculateDistanceKm(bp.latitude,bp.longitude,stop.latitude,stop.longitude)||
     String(a.driverName??a.email).localeCompare(String(b.driverName??b.email));
   });
   const chosen=eligible[0],bucket=buckets.get(chosen.driverUserId)??[];
   bucket.push(stop);buckets.set(chosen.driverUserId,bucket);
   projected.set(chosen.driverUserId,(projected.get(chosen.driverUserId)??0)+1);
   lastStop.set(chosen.driverUserId,{latitude:stop.latitude,longitude:stop.longitude});
  }
  const routes=[];
  for(const driver of drivers.filter(d=>buckets.has(d.driverUserId))){
   const route=await buildRoadAwareRoute(start,buckets.get(driver.driverUserId)!.map(s=>({id:s.id,latitude:s.latitude,longitude:s.longitude})));
   routes.push({driverUserId:driver.driverUserId,driverName:driver.driverName??driver.email,
    existingActiveDeliveries:Number(driver.activeDeliveryCount??0),proposedStopCount:route.stops.length,
    totalDistanceKm:route.totalDistanceKm,totalDurationSeconds:route.totalDurationSeconds,
    routingProvider:route.routingProvider,routingWarning:route.routingWarning,
    stops:route.stops.map((stop:any)=>({...stop,orderNumber:stops.find(s=>s.id===stop.id)?.orderNumber??null,
     status:stops.find(s=>s.id===stop.id)?.status??null}))});
  }
  const assignments=routes.flatMap(route=>route.stops.map(stop=>({deliveryId:stop.id,driverUserId:route.driverUserId,
   sequence:stop.sequence,orderNumber:stop.orderNumber})));
  const roadAware=globalRoadRoute.routingProvider==="configured-road-routing"||routes.some((r:any)=>r.routingProvider==="configured-road-routing");
  return {storeId,generatedAt:new Date().toISOString(),method:roadAware?"workload-balanced-road-aware-preview":"workload-balanced-nearest-neighbour-fallback",
   routingProvider:roadAware?"configured-road-routing":"straight-line-fallback",routingWarning:globalRoadRoute.routingWarning,
   isPreview:true,stopCount:assignments.length,drivers:routes,assignments};
 });
}

export async function applyDeliveryDispatchPlan(tenantId:string,storeId:string,actorUserId:string,
 assignments:Array<{deliveryId:string;driverUserId:string}>){
 if(!assignments.length||assignments.length>100||new Set(assignments.map(x=>x.deliveryId)).size!==assignments.length)
  throw fail("DELIVERY_DISPATCH_PLAN_ASSIGNMENTS_INVALID",400);
 return withTenantTransaction(tenantId,async tx=>{
  const deliveryIds=assignments.map(x=>x.deliveryId),driverIds=[...new Set(assignments.map(x=>x.driverUserId))];
  const rows=await sequelize.query<any>(`SELECT d.id,d.status,sl.starts_at AS "scheduledAt"
   FROM delivery.deliveries d LEFT JOIN delivery.delivery_slots sl ON sl.id=d.slot_id AND sl.tenant_id=d.tenant_id
   WHERE d.tenant_id=:tenantId AND d.store_id=:storeId AND d.id IN (:deliveryIds) FOR UPDATE OF d`,
   {replacements:{tenantId,storeId,deliveryIds},type:QueryTypes.SELECT,transaction:tx});
  if(rows.length!==assignments.length||rows.some(r=>!["queued","assigned","failed"].includes(r.status)))
   throw fail("DELIVERY_DISPATCH_PLAN_STALE_OR_INELIGIBLE",409);
  const members=await sequelize.query<any>(`SELECT user_id FROM store.store_memberships
   WHERE tenant_id=:tenantId AND store_id=:storeId AND status='active' AND user_id IN (:driverIds) FOR UPDATE`,
   {replacements:{tenantId,storeId,driverIds},type:QueryTypes.SELECT,transaction:tx});
  if(members.length!==driverIds.length)throw fail("DELIVERY_DISPATCH_DRIVER_NOT_ACTIVE_MEMBER",403);
  for(const assignment of assignments){
   const delivery=rows.find(r=>r.id===assignment.deliveryId)!;
   const schedule=await sequelize.query<any>(`SELECT EXISTS(SELECT 1 FROM delivery.driver_availability_windows
    WHERE tenant_id=:tenantId AND store_id=:storeId AND driver_user_id=:driverId) AS "hasSchedule",
    EXISTS(SELECT 1 FROM delivery.driver_availability_windows WHERE tenant_id=:tenantId AND store_id=:storeId
     AND driver_user_id=:driverId AND status='available' AND starts_at<=:scheduledAt AND ends_at>:scheduledAt) AS available`,
    {replacements:{tenantId,storeId,driverId:assignment.driverUserId,scheduledAt:delivery.scheduledAt??new Date()},
     type:QueryTypes.SELECT,transaction:tx});
   if(schedule[0]?.hasSchedule&&!schedule[0]?.available)throw fail("DELIVERY_DRIVER_NOT_AVAILABLE_FOR_SCHEDULED_WINDOW",409);
  }
  for(const assignment of assignments){
   const delivery=rows.find(r=>r.id===assignment.deliveryId)!;
   await sequelize.query(`UPDATE delivery.deliveries SET assigned_driver_user_id=:driverId,assigned_at=now(),
    status='assigned',failure_reason=NULL,updated_at=now() WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:deliveryId`,
    {replacements:{tenantId,storeId,deliveryId:assignment.deliveryId,driverId:assignment.driverUserId},transaction:tx});
   await sequelize.query(`INSERT INTO delivery.delivery_events(tenant_id,delivery_id,event_type,from_status,to_status,note,actor_user_id)
    VALUES(:tenantId,:deliveryId,'driver_assigned',:from,'assigned','workload_balanced_dispatch_plan',:actor)`,
    {replacements:{tenantId,deliveryId:assignment.deliveryId,from:delivery.status,actor:actorUserId},transaction:tx});
  }
  return {assignedCount:assignments.length,driverCount:driverIds.length,deliveryIds};
 });
}

export async function getCustomerDeliveryEvidence(tenantId:string,userId:string,orderId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const proof=await sequelize.query<any>(`SELECT p.recipient_name AS "recipientName",p.signature_text AS "signatureText",
   p.photo_mime AS "photoMimeType",p.photo_bytes IS NOT NULL AS "photoAvailable",p.created_at AS "verifiedAt",
   u.display_name AS "driverName"
   FROM delivery.delivery_proofs p JOIN delivery.deliveries d ON d.id=p.delivery_id AND d.tenant_id=p.tenant_id
   JOIN commerce.orders o ON o.id=d.order_id AND o.tenant_id=d.tenant_id
   JOIN commerce.customers c ON c.id=o.customer_id AND c.tenant_id=o.tenant_id
   LEFT JOIN identity.users u ON u.id=p.driver_user_id
   WHERE p.tenant_id=:tenantId AND o.id=:orderId AND c.user_id=:userId LIMIT 1`,
   {replacements:{tenantId,orderId,userId},type:QueryTypes.SELECT,transaction:tx});
  const disputes=await sequelize.query<any>(`SELECT id,category,description,status,resolution_note AS "resolutionNote",
   created_at AS "createdAt",updated_at AS "updatedAt"
   FROM delivery.delivery_disputes d JOIN commerce.orders o ON o.id=d.order_id AND o.tenant_id=d.tenant_id
   JOIN commerce.customers c ON c.id=o.customer_id AND c.tenant_id=o.tenant_id
   WHERE d.tenant_id=:tenantId AND d.order_id=:orderId AND c.user_id=:userId ORDER BY d.created_at DESC`,
   {replacements:{tenantId,orderId,userId},type:QueryTypes.SELECT,transaction:tx});
  return {proof:proof[0]??null,disputes};
 });
}
export async function createCustomerDeliveryDispute(tenantId:string,userId:string,orderId:string,input:{
 category:"not_received"|"damaged"|"missing_items"|"wrong_recipient"|"late_delivery"|"other";
 description:string;idempotencyKey:string;
}){
 if(!/^[A-Za-z0-9._:-]{12,120}$/.test(input.idempotencyKey))throw fail("DELIVERY_DISPUTE_IDEMPOTENCY_KEY_INVALID",400);
 const payloadHash=createHash("sha256").update(JSON.stringify({category:input.category,description:input.description.trim()})).digest("hex");
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT d.id,d.store_id,d.status,o.customer_id
   FROM delivery.deliveries d JOIN commerce.orders o ON o.id=d.order_id AND o.tenant_id=d.tenant_id
   JOIN commerce.customers c ON c.id=o.customer_id AND c.tenant_id=o.tenant_id
   WHERE d.tenant_id=:tenantId AND o.id=:orderId AND c.user_id=:userId FOR UPDATE OF d`,
   {replacements:{tenantId,orderId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("DELIVERY_NOT_FOUND",404);
  if(!["delivered","failed","returned","in_transit"].includes(rows[0].status))throw fail("DELIVERY_ISSUE_NOT_YET_REPORTABLE",409);
  const old=await sequelize.query<any>(`SELECT id,payload_hash AS "payloadHash",status FROM delivery.delivery_disputes
   WHERE tenant_id=:tenantId AND customer_id=:customerId AND idempotency_key=:key FOR UPDATE`,
   {replacements:{tenantId,customerId:rows[0].customer_id,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(old.length){if(old[0].payloadHash!==payloadHash)throw fail("DELIVERY_DISPUTE_IDEMPOTENCY_CONFLICT",409);return {id:old[0].id,status:old[0].status,replayed:true};}
  const created=await sequelize.query<any>(`INSERT INTO delivery.delivery_disputes
   (tenant_id,store_id,order_id,delivery_id,customer_id,category,description,idempotency_key,payload_hash)
   VALUES(:tenantId,:storeId,:orderId,:deliveryId,:customerId,:category,:description,:key,:payloadHash)
   RETURNING id,category,description,status,created_at AS "createdAt"`,
   {replacements:{tenantId,storeId:rows[0].store_id,orderId,deliveryId:rows[0].id,customerId:rows[0].customer_id,
    category:input.category,description:input.description.trim(),key:input.idempotencyKey,payloadHash},
    type:QueryTypes.SELECT,transaction:tx});
  return {...created[0],replayed:false};
 });
}
export async function listStoreDeliveryDisputes(tenantId:string,storeId:string,status?:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT d.id,d.order_id AS "orderId",o.order_number AS "orderNumber",
  d.delivery_id AS "deliveryId",d.customer_id AS "customerId",c.display_name AS "customerName",
  d.category,d.description,d.status,d.resolution_note AS "resolutionNote",d.created_at AS "createdAt",
  d.updated_at AS "updatedAt" FROM delivery.delivery_disputes d
  JOIN commerce.orders o ON o.id=d.order_id AND o.tenant_id=d.tenant_id
  JOIN commerce.customers c ON c.id=d.customer_id AND c.tenant_id=d.tenant_id
  WHERE d.tenant_id=:tenantId AND d.store_id=:storeId AND (:status IS NULL OR d.status=:status)
  ORDER BY d.created_at DESC LIMIT 200`,
  {replacements:{tenantId,storeId,status:status??null},type:QueryTypes.SELECT,transaction:tx}));
}
export async function reviewStoreDeliveryDispute(tenantId:string,storeId:string,actorUserId:string,disputeId:string,
 input:{status:"in_review"|"resolved"|"rejected";resolutionNote?:string|null}){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT id,status FROM delivery.delivery_disputes
   WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:disputeId FOR UPDATE`,
   {replacements:{tenantId,storeId,disputeId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("DELIVERY_DISPUTE_NOT_FOUND",404);
  const allowed:Record<string,string[]>={open:["in_review","resolved","rejected"],in_review:["resolved","rejected"]};
  if(!allowed[rows[0].status]?.includes(input.status))throw fail("INVALID_DELIVERY_DISPUTE_TRANSITION",409);
  if(["resolved","rejected"].includes(input.status)&&!input.resolutionNote?.trim())throw fail("DELIVERY_DISPUTE_RESOLUTION_NOTE_REQUIRED",400);
  const result=await sequelize.query<any>(`UPDATE delivery.delivery_disputes SET status=:status,
   resolution_note=:note,reviewed_by=:actor,updated_at=now() WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:disputeId
   RETURNING id,status,resolution_note AS "resolutionNote",updated_at AS "updatedAt"`,
   {replacements:{tenantId,storeId,disputeId,status:input.status,note:input.resolutionNote?.trim()||null,actor:actorUserId},
    type:QueryTypes.SELECT,transaction:tx});
  return result[0];
 });
}
 
export async function generateRecurringDeliverySlots(tenantId:string,storeId:string,fromDate:string,toDate:string){
 const start=Date.parse(fromDate+"T00:00:00Z"),end=Date.parse(toDate+"T00:00:00Z");
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<start||end-start>30*86400000)throw fail("DELIVERY_SLOT_GENERATION_RANGE_INVALID",400);
 return withTenantTransaction(tenantId,async tx=>{
  const cfg=await sequelize.query<any>(\`SELECT p.weekly_slot_schedule AS schedule,p.slot_duration_minutes AS duration,p.default_slot_capacity AS capacity,p.slot_cutoff_minutes AS cutoff,p.slot_generation_days AS generation_days,s.timezone FROM delivery.store_delivery_profiles p JOIN store.stores s ON s.id=p.store_id AND s.tenant_id=p.tenant_id WHERE p.tenant_id=:tenantId AND p.store_id=:storeId AND p.enabled=true FOR SHARE OF p\`,
   {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  if(!cfg.length)throw fail("DELIVERY_PROFILE_NOT_ENABLED",409);
  if(!Array.isArray(cfg[0].schedule)||!cfg[0].schedule.length)throw fail("DELIVERY_WEEKLY_SCHEDULE_NOT_CONFIGURED",409);
  if(end-start>Number(cfg[0].generation_days)*86400000)throw fail("DELIVERY_SLOT_GENERATION_EXCEEDS_CONFIGURED_HORIZON",400);
  const rows=await sequelize.query<any>(\`WITH cfg AS(SELECT p.weekly_slot_schedule schedule,p.slot_duration_minutes duration,p.default_slot_capacity capacity,p.slot_cutoff_minutes cutoff,s.timezone FROM delivery.store_delivery_profiles p JOIN store.stores s ON s.id=p.store_id AND s.tenant_id=p.tenant_id WHERE p.tenant_id=:tenantId AND p.store_id=:storeId),days AS(SELECT d::date day FROM generate_series(CAST(:fromDate AS date),CAST(:toDate AS date),interval '1 day') d),windows AS(
   SELECT ((d.day+(w->>'opensAt')::time) AT TIME ZONE cfg.timezone) opens_at,((d.day+(w->>'closesAt')::time) AT TIME ZONE cfg.timezone) closes_at,d.day,cfg.duration,cfg.capacity,cfg.cutoff,cfg.timezone
   FROM days d CROSS JOIN cfg CROSS JOIN LATERAL jsonb_array_elements(cfg.schedule) w
   WHERE (w->>'enabled')::boolean=true AND (w->>'weekday')::int=EXTRACT(DOW FROM d.day)::int
    AND NOT EXISTS(SELECT 1 FROM delivery.slot_special_hours sh WHERE sh.tenant_id=:tenantId AND sh.store_id=:storeId AND sh.special_date=d.day)
    AND NOT EXISTS(SELECT 1 FROM delivery.slot_recurring_holiday_templates h
      WHERE h.tenant_id=:tenantId AND h.store_id=:storeId AND h.active=true
       AND h.month=EXTRACT(MONTH FROM d.day)::int
       AND ((h.rule_type='fixed_date' AND h.day=EXTRACT(DAY FROM d.day)::int)
        OR (h.rule_type='nth_weekday' AND h.weekday=EXTRACT(DOW FROM d.day)::int
         AND ((h.ordinal=-1 AND EXTRACT(MONTH FROM (d.day+interval '7 days'))::int<>h.month)
          OR (h.ordinal>0 AND ((EXTRACT(DAY FROM d.day)::int-1)/7+1)=h.ordinal))))
   UNION ALL
   SELECT ((d.day+sh.opens_at) AT TIME ZONE cfg.timezone),((d.day+sh.closes_at) AT TIME ZONE cfg.timezone),d.day,cfg.duration,COALESCE(sh.capacity_override,cfg.capacity),cfg.cutoff,cfg.timezone
   FROM days d CROSS JOIN cfg JOIN delivery.slot_special_hours sh ON sh.tenant_id=:tenantId AND sh.store_id=:storeId AND sh.special_date=d.day
   WHERE sh.is_closed=false
    AND NOT EXISTS(SELECT 1 FROM delivery.slot_recurring_holiday_templates h
      WHERE h.tenant_id=:tenantId AND h.store_id=:storeId AND h.active=true
       AND h.month=EXTRACT(MONTH FROM d.day)::int
       AND ((h.rule_type='fixed_date' AND h.day=EXTRACT(DAY FROM d.day)::int)
        OR (h.rule_type='nth_weekday' AND h.weekday=EXTRACT(DOW FROM d.day)::int
         AND ((h.ordinal=-1 AND EXTRACT(MONTH FROM (d.day+interval '7 days'))::int<>h.month)
          OR (h.ordinal>0 AND ((EXTRACT(DAY FROM d.day)::int-1)/7+1)=h.ordinal))))
  ),candidates AS(SELECT gs starts_at,gs+make_interval(mins=>w.duration) ends_at,w.capacity,w.day FROM windows w CROSS JOIN LATERAL generate_series(w.opens_at,w.closes_at-make_interval(mins=>w.duration),make_interval(mins=>w.duration)) gs WHERE gs>now()+make_interval(mins=>w.cutoff) AND NOT EXISTS(SELECT 1 FROM delivery.slot_blackout_dates b WHERE b.tenant_id=:tenantId AND b.store_id=:storeId AND b.blackout_date=w.day
    AND (b.starts_at IS NULL OR ((gs AT TIME ZONE w.timezone)::time<b.ends_at AND ((gs+make_interval(mins=>w.duration)) AT TIME ZONE w.timezone)::time>b.starts_at)))) INSERT INTO delivery.delivery_slots(tenant_id,store_id,starts_at,ends_at,capacity) SELECT :tenantId,:storeId,c.starts_at,c.ends_at,c.capacity FROM candidates c ON CONFLICT(tenant_id,store_id,starts_at) DO NOTHING RETURNING id,starts_at AS "startsAt",ends_at AS "endsAt",capacity,reserved_count AS "reservedCount"\`,
   {replacements:{tenantId,storeId,fromDate,toDate},type:QueryTypes.SELECT,transaction:tx});
  return {generatedCount:rows.length,slots:rows,timezone:cfg[0].timezone,fromDate,toDate};
 });
}
export async function listDeliveryBlackoutDates(tenantId:string,storeId:string,fromDate:string,toDate:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(\`SELECT id,blackout_date AS "blackoutDate",starts_at::text AS "startsAtLocal",ends_at::text AS "endsAtLocal",reason FROM delivery.slot_blackout_dates WHERE tenant_id=:tenantId AND store_id=:storeId AND blackout_date>=:fromDate AND blackout_date<=:toDate ORDER BY blackout_date,starts_at NULLS FIRST\`,{replacements:{tenantId,storeId,fromDate,toDate},type:QueryTypes.SELECT,transaction:tx}));
}
export async function createDeliveryBlackoutDate(tenantId:string,storeId:string,actorUserId:string,input:{blackoutDate:string;reason?:string|null;startsAtLocal?:string|null;endsAtLocal?:string|null}){
 const start=input.startsAtLocal??null,end=input.endsAtLocal??null;
 if((start===null)!==(end===null)||(start!==null&&(!/^([01]\d|2[0-3]):[0-5]\d$/.test(start)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(end!)||end!<=start)))throw fail("DELIVERY_BLACKOUT_TIME_WINDOW_INVALID",400);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(input.blackoutDate)||!Number.isFinite(Date.parse(input.blackoutDate+"T00:00:00Z")))throw fail("DELIVERY_BLACKOUT_DATE_INVALID",400);
 return withTenantTransaction(tenantId,async tx=>{
  const stores=await sequelize.query<any>("SELECT id FROM store.stores WHERE tenant_id=:tenantId AND id=:storeId AND status='active' FOR UPDATE",
   {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  if(!stores.length)throw fail("ACTIVE_STORE_NOT_FOUND",404);
  const existing=await sequelize.query<any>(`SELECT id,starts_at::text AS starts_at,ends_at::text AS ends_at FROM delivery.slot_blackout_dates
   WHERE tenant_id=:tenantId AND store_id=:storeId AND blackout_date=:date FOR UPDATE`,
   {replacements:{tenantId,storeId,date:input.blackoutDate},type:QueryTypes.SELECT,transaction:tx});
  if(start===null&&existing.some((x:any)=>x.starts_at!==null))throw fail("DELIVERY_BLACKOUT_FULL_DAY_CONFLICTS_WITH_PARTIAL_WINDOWS",409);
  if(start!==null&&existing.some((x:any)=>x.starts_at===null))throw fail("DELIVERY_BLACKOUT_PARTIAL_WINDOW_CONFLICTS_WITH_FULL_DAY",409);
  if(start!==null&&existing.some((x:any)=>{const oldStart=String(x.starts_at).slice(0,5),oldEnd=String(x.ends_at).slice(0,5);return !(oldStart===start&&oldEnd===end)&&start<oldEnd&&end!>oldStart;}))throw fail("DELIVERY_BLACKOUT_WINDOWS_OVERLAP",409);
  const values={tenantId,storeId,date:input.blackoutDate,start,end,reason:input.reason?.trim()||null,actor:actorUserId};
  if(start===null){
   const rows=await sequelize.query<any>(`INSERT INTO delivery.slot_blackout_dates(tenant_id,store_id,blackout_date,starts_at,ends_at,reason,created_by)
    VALUES(:tenantId,:storeId,:date,NULL,NULL,:reason,:actor)
    ON CONFLICT(tenant_id,store_id,blackout_date) WHERE starts_at IS NULL AND ends_at IS NULL DO UPDATE SET reason=EXCLUDED.reason
    RETURNING id,blackout_date AS "blackoutDate",starts_at::text AS "startsAtLocal",ends_at::text AS "endsAtLocal",reason`,
    {replacements:values,type:QueryTypes.SELECT,transaction:tx});
   return rows[0];
  }
  const rows=await sequelize.query<any>(`INSERT INTO delivery.slot_blackout_dates(tenant_id,store_id,blackout_date,starts_at,ends_at,reason,created_by)
   VALUES(:tenantId,:storeId,:date,:start,:end,:reason,:actor)
   ON CONFLICT(tenant_id,store_id,blackout_date,starts_at,ends_at) WHERE starts_at IS NOT NULL AND ends_at IS NOT NULL DO UPDATE SET reason=EXCLUDED.reason
   RETURNING id,blackout_date AS "blackoutDate",starts_at::text AS "startsAtLocal",ends_at::text AS "endsAtLocal",reason`,
   {replacements:values,type:QueryTypes.SELECT,transaction:tx});
  return rows[0];
 });
}
export async function importDeliveryBlackoutDates(tenantId:string,storeId:string,actorUserId:string,entries:{blackoutDate:string;reason?:string|null}[]){
 if(!entries.length||entries.length>500)throw fail("DELIVERY_BLACKOUT_IMPORT_RANGE_INVALID",400);
 const seen=new Set<string>();
 for(const item of entries){
  if(!/^\\d{4}-\\d{2}-\\d{2}$/.test(item.blackoutDate)||!Number.isFinite(Date.parse(item.blackoutDate+"T00:00:00Z")))throw fail("DELIVERY_BLACKOUT_IMPORT_DATE_INVALID",400);
  if(seen.has(item.blackoutDate))throw fail("DELIVERY_BLACKOUT_IMPORT_DUPLICATE_DATE",400);
  seen.add(item.blackoutDate);
 }
 return withTenantTransaction(tenantId,async tx=>{
  const existing=await sequelize.query<any>("SELECT blackout_date::text AS date FROM delivery.slot_blackout_dates WHERE tenant_id=:tenantId AND store_id=:storeId AND blackout_date IN (:dates) FOR UPDATE",
   {replacements:{tenantId,storeId,dates:entries.map(x=>x.blackoutDate)},type:QueryTypes.SELECT,transaction:tx});
  const partialExisting=await sequelize.query<any>("SELECT id,blackout_date::text AS date FROM delivery.slot_blackout_dates WHERE tenant_id=:tenantId AND store_id=:storeId AND blackout_date IN (:dates) AND starts_at IS NOT NULL FOR UPDATE",
   {replacements:{tenantId,storeId,dates:entries.map(x=>x.blackoutDate)},type:QueryTypes.SELECT,transaction:tx});
  if(partialExisting.length)throw fail("DELIVERY_BLACKOUT_FULL_DAY_IMPORT_CONFLICTS_WITH_PARTIAL_WINDOWS",409);
  const prior=new Set(existing.map((x:any)=>String(x.date).slice(0,10)));let created=0,updated=0;
  const imported:any[]=[];
  for(const item of entries){
   const rows=await sequelize.query<any>("INSERT INTO delivery.slot_blackout_dates(tenant_id,store_id,blackout_date,reason,created_by) VALUES(:tenantId,:storeId,:date,:reason,:actor) ON CONFLICT(tenant_id,store_id,blackout_date) WHERE starts_at IS NULL AND ends_at IS NULL DO UPDATE SET reason=EXCLUDED.reason RETURNING id,blackout_date AS \"blackoutDate\",reason",
    {replacements:{tenantId,storeId,date:item.blackoutDate,reason:item.reason?.trim()||"Imported holiday closure",actor:actorUserId},type:QueryTypes.SELECT,transaction:tx});
   if(prior.has(item.blackoutDate))updated++;else created++;
   imported.push(rows[0]);
  }
  return {createdCount:created,updatedCount:updated,importedCount:imported.length,dates:imported};
 });
}


function decodeHolidayIcsText(value:string){return value.replace(/\\\\n/gi," ").replace(/\\\\,/g,",").replace(/\\\\;/g,";").replace(/\\\\\\\\/g,"\\\\").replace(/[\\u0000-\\u001f\\u007f]/g," ").trim().slice(0,240);}
function icsDate(value:string){const m=value.match(/^(\\d{4})(\\d{2})(\\d{2})$/);if(!m)return null;const iso=`${m[1]}-${m[2]}-${m[3]}`,d=new Date(iso+"T00:00:00Z");return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===iso?iso:null;}
export function parseHolidayIcs(content:string,fromDate:string,toDate:string){
 if(!content.includes("BEGIN:VCALENDAR")||!content.includes("END:VCALENDAR"))throw fail("DELIVERY_HOLIDAY_ICS_CALENDAR_INVALID",422);
 const unfolded=content.replace(/\\r?\\n[ \\t]/g,""),lines=unfolded.split(/\\r?\\n/),dates=new Map<string,string>();
 if(lines.length>50000)throw fail("DELIVERY_HOLIDAY_ICS_LINE_LIMIT_EXCEEDED",413);
 let event:any=null,skippedTimedEventCount=0,parsedEventCount=0;
 for(const line of lines){
  if(line==="BEGIN:VEVENT"){event={};continue;}
  if(line==="END:VEVENT"&&event){
   parsedEventCount++;
   const start=event.dtstart?icsDate(event.dtstart):null,end=event.dtend?icsDate(event.dtend):null;
   if(!start){skippedTimedEventCount++;event=null;continue;}
   const endExclusive=end??new Date(Date.parse(start+"T00:00:00Z")+86400000).toISOString().slice(0,10);
   let cursor=Date.parse(start+"T00:00:00Z"),stop=Date.parse(endExclusive+"T00:00:00Z");
   if(!Number.isFinite(stop)||stop<=cursor||stop-cursor>366*86400000)throw fail("DELIVERY_HOLIDAY_FEED_EVENT_RANGE_INVALID",422);
   const reason=decodeHolidayIcsText(event.summary??"Imported public holiday");
   for(;cursor<stop;cursor+=86400000){const date=new Date(cursor).toISOString().slice(0,10);if(date>=fromDate&&date<=toDate)dates.set(date,dates.has(date)?(dates.get(date)+"; "+reason).slice(0,240):reason);}
   event=null;continue;
  }
  if(!event)continue;
  const colon=line.indexOf(":");if(colon<0)continue;
  const key=line.slice(0,colon).split(";")[0].toUpperCase(),value=line.slice(colon+1);
  if(key==="DTSTART"||key==="DTEND"){if(/^\\d{8}$/.test(value))event[key.toLowerCase()]=value;else event[key.toLowerCase()]=null;}
  else if(key==="SUMMARY")event.summary=value;
 }
 return {entries:[...dates.entries()].map(([blackoutDate,reason])=>({blackoutDate,reason})),parsedEventCount,skippedTimedEventCount};
}
async function readHolidayFeedBounded(response:Response,maxBytes=1048576){
 const reader=response.body?.getReader();if(!reader)return "";
 const chunks:Uint8Array[]=[];let total=0;
 try{while(true){const part=await reader.read();if(part.done)break;total+=part.value.byteLength;if(total>maxBytes){await reader.cancel();throw fail("DELIVERY_HOLIDAY_FEED_TOO_LARGE",413);}chunks.push(part.value);}}
 finally{reader.releaseLock();}
 const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 return new TextDecoder("utf-8",{fatal:true}).decode(bytes);
}
export async function importDeliveryHolidayFeed(tenantId:string,storeId:string,actorUserId:string,input:{providerCode:string;fromDate:string;toDate:string}){
 const fromTime=Date.parse(input.fromDate+"T00:00:00Z"),toTime=Date.parse(input.toDate+"T00:00:00Z");
 if(!/^\\d{4}-\\d{2}-\\d{2}$/.test(input.fromDate)||!/^\\d{4}-\\d{2}-\\d{2}$/.test(input.toDate)||!Number.isFinite(fromTime)||!Number.isFinite(toTime)||new Date(fromTime).toISOString().slice(0,10)!==input.fromDate||new Date(toTime).toISOString().slice(0,10)!==input.toDate||toTime<fromTime||toTime-fromTime>730*86400000)throw fail("DELIVERY_HOLIDAY_FEED_RANGE_INVALID",400);
 let providers:any={};try{providers=JSON.parse(process.env.DELIVERY_HOLIDAY_FEEDS_JSON??"{}");}catch{throw fail("DELIVERY_HOLIDAY_FEED_CONFIGURATION_INVALID",503);}
 if(["__proto__","prototype","constructor"].includes(input.providerCode))throw fail("DELIVERY_HOLIDAY_FEED_PROVIDER_NOT_CONFIGURED",404);\n const config=providers[input.providerCode];
 if(!config||typeof config.url!=="string")throw fail("DELIVERY_HOLIDAY_FEED_PROVIDER_NOT_CONFIGURED",404);
 let url:URL;try{url=new URL(config.url);}catch{throw fail("DELIVERY_HOLIDAY_FEED_URL_INVALID",503);}
 const hostname=url.hostname.replace(/^\\[|\\]$/g,"").toLowerCase();\n if(url.protocol!=="https:"||url.username||url.password||url.port&&url.port!=="443"||isIP(hostname)||hostname==="localhost"||hostname.endsWith(".localhost")||hostname.endsWith(".local")||hostname.endsWith(".internal"))throw fail("DELIVERY_HOLIDAY_FEED_URL_MUST_BE_PUBLIC_HTTPS",503);
 let response:Response;try{response=await fetch(url,{method:"GET",headers:{accept:"text/calendar,text/plain;q=0.9"},redirect:"error",signal:AbortSignal.timeout(10000)});}catch{throw fail("DELIVERY_HOLIDAY_FEED_PROVIDER_UNAVAILABLE",502);}
 if(!response.ok)throw fail("DELIVERY_HOLIDAY_FEED_PROVIDER_FAILED",502);
 const contentType=(response.headers.get("content-type")??"").toLowerCase();if(contentType&&!contentType.includes("text/calendar")&&!contentType.includes("text/plain")&&!contentType.includes("application/octet-stream"))throw fail("DELIVERY_HOLIDAY_FEED_CONTENT_TYPE_INVALID",502);
 const content=await readHolidayFeedBounded(response),parsed=parseHolidayIcs(content,input.fromDate,input.toDate);
 if(!parsed.entries.length)return {providerCode:input.providerCode,createdCount:0,updatedCount:0,importedCount:0,parsedEventCount:parsed.parsedEventCount,skippedTimedEventCount:parsed.skippedTimedEventCount};
 if(parsed.entries.length>500)throw fail("DELIVERY_HOLIDAY_FEED_IMPORT_LIMIT_EXCEEDED",413);
 const result=await importDeliveryBlackoutDates(tenantId,storeId,actorUserId,parsed.entries);
 return {providerCode:input.providerCode,...result,parsedEventCount:parsed.parsedEventCount,skippedTimedEventCount:parsed.skippedTimedEventCount};
}

export async function deleteDeliveryBlackoutDate(tenantId:string,storeId:string,id:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(\`DELETE FROM delivery.slot_blackout_dates WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:id RETURNING id\`,{replacements:{tenantId,storeId,id},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("DELIVERY_BLACKOUT_DATE_NOT_FOUND",404);
  return {id:rows[0].id,deleted:true};
 });
}

export async function listDeliverySpecialHours(tenantId:string,storeId:string,fromDate:string,toDate:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id,special_date AS "specialDate",is_closed AS "isClosed",opens_at::text AS "opensAtLocal",closes_at::text AS "closesAtLocal",capacity_override AS "capacityOverride",reason
  FROM delivery.slot_special_hours WHERE tenant_id=:tenantId AND store_id=:storeId AND special_date BETWEEN :fromDate AND :toDate
  ORDER BY special_date`,{replacements:{tenantId,storeId,fromDate,toDate},type:QueryTypes.SELECT,transaction:tx}));
}
export async function upsertDeliverySpecialHours(tenantId:string,storeId:string,actorUserId:string,input:{specialDate:string;isClosed:boolean;opensAtLocal?:string|null;closesAtLocal?:string|null;capacityOverride?:number|null;reason?:string|null}){
 const opens=input.opensAtLocal??null,closes=input.closesAtLocal??null;
 if(input.isClosed?(opens!==null||closes!==null):(opens===null||closes===null||closes<=opens))throw fail("DELIVERY_SPECIAL_HOURS_WINDOW_INVALID",400);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(input.specialDate)||!Number.isFinite(Date.parse(input.specialDate+"T00:00:00Z")))throw fail("DELIVERY_SPECIAL_HOURS_DATE_INVALID",400);
 return withTenantTransaction(tenantId,async tx=>{
  const store=await sequelize.query<any>("SELECT id FROM store.stores WHERE tenant_id=:tenantId AND id=:storeId AND status='active' FOR UPDATE",
   {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  if(!store.length)throw fail("ACTIVE_STORE_NOT_FOUND",404);
  const rows=await sequelize.query<any>(`INSERT INTO delivery.slot_special_hours(tenant_id,store_id,special_date,is_closed,opens_at,closes_at,capacity_override,reason,created_by)
   VALUES(:tenantId,:storeId,:date,:closed,:opens,:closes,:capacity,:reason,:actor)
   ON CONFLICT(tenant_id,store_id,special_date) DO UPDATE SET is_closed=EXCLUDED.is_closed,opens_at=EXCLUDED.opens_at,
    closes_at=EXCLUDED.closes_at,capacity_override=EXCLUDED.capacity_override,reason=EXCLUDED.reason,updated_at=now()
   RETURNING id,special_date AS "specialDate",is_closed AS "isClosed",opens_at::text AS "opensAtLocal",closes_at::text AS "closesAtLocal",capacity_override AS "capacityOverride",reason`,
   {replacements:{tenantId,storeId,date:input.specialDate,closed:input.isClosed,opens,closes,capacity:input.capacityOverride??null,reason:input.reason?.trim()||null,actor:actorUserId},type:QueryTypes.SELECT,transaction:tx});
  return rows[0];
 });
}
export async function deleteDeliverySpecialHours(tenantId:string,storeId:string,id:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`DELETE FROM delivery.slot_special_hours WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:id RETURNING id`,
   {replacements:{tenantId,storeId,id},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("DELIVERY_SPECIAL_HOURS_NOT_FOUND",404);
  return {id:rows[0].id,deleted:true};
 });
}

export async function listDeliveryRecurringHolidayTemplates(tenantId:string,storeId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id,rule_type AS "ruleType",month,day,weekday,ordinal,reason,active,created_at AS "createdAt",updated_at AS "updatedAt"
  FROM delivery.slot_recurring_holiday_templates WHERE tenant_id=:tenantId AND store_id=:storeId ORDER BY month,rule_type,day,weekday,ordinal`,
  {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx}));
}
export async function upsertDeliveryRecurringHolidayTemplate(tenantId:string,storeId:string,actorUserId:string,input:{ruleType:"fixed_date"|"nth_weekday";month:number;day?:number|null;weekday?:number|null;ordinal?:number|null;reason?:string|null;active?:boolean}){
 if(input.ruleType==="fixed_date"?(input.day===null||input.day===undefined||input.day<1||input.day>31||input.weekday!=null||input.ordinal!=null):(input.day!=null||input.weekday==null||input.weekday<0||input.weekday>6||input.ordinal==null||!(input.ordinal===-1||(input.ordinal>=1&&input.ordinal<=5))))throw fail("DELIVERY_RECURRING_HOLIDAY_RULE_INVALID",400);
 if(input.month<1||input.month>12)throw fail("DELIVERY_RECURRING_HOLIDAY_MONTH_INVALID",400);
 return withTenantTransaction(tenantId,async tx=>{
  const stores=await sequelize.query<any>("SELECT id FROM store.stores WHERE tenant_id=:tenantId AND id=:storeId AND status='active' FOR UPDATE",
   {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  if(!stores.length)throw fail("ACTIVE_STORE_NOT_FOUND",404);
  const values={tenantId,storeId,ruleType:input.ruleType,month:input.month,day:input.day??null,weekday:input.weekday??null,ordinal:input.ordinal??null,reason:input.reason?.trim()||null,active:input.active??true,actor:actorUserId};
  const prior=await sequelize.query<any>(`SELECT id FROM delivery.slot_recurring_holiday_templates WHERE tenant_id=:tenantId AND store_id=:storeId
   AND rule_type=:ruleType AND month=:month AND day IS NOT DISTINCT FROM :day::integer
   AND weekday IS NOT DISTINCT FROM :weekday::integer AND ordinal IS NOT DISTINCT FROM :ordinal::integer FOR UPDATE`,
   {replacements:values,type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){
   const rows=await sequelize.query<any>(`UPDATE delivery.slot_recurring_holiday_templates SET reason=:reason,active=:active,updated_at=now()
    WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:id
    RETURNING id,rule_type AS "ruleType",month,day,weekday,ordinal,reason,active,updated_at AS "updatedAt"`,
    {replacements:{...values,id:prior[0].id},type:QueryTypes.SELECT,transaction:tx});
   return rows[0];
  }
  const rows=await sequelize.query<any>(`INSERT INTO delivery.slot_recurring_holiday_templates(tenant_id,store_id,rule_type,month,day,weekday,ordinal,reason,active,created_by)
   VALUES(:tenantId,:storeId,:ruleType,:month,:day,:weekday,:ordinal,:reason,:active,:actor)
   RETURNING id,rule_type AS "ruleType",month,day,weekday,ordinal,reason,active,created_at AS "createdAt"`,
   {replacements:values,type:QueryTypes.SELECT,transaction:tx});
  return rows[0];
 });
}
export async function deleteDeliveryRecurringHolidayTemplate(tenantId:string,storeId:string,id:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`DELETE FROM delivery.slot_recurring_holiday_templates WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:id RETURNING id`,
   {replacements:{tenantId,storeId,id},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("DELIVERY_RECURRING_HOLIDAY_TEMPLATE_NOT_FOUND",404);
  return {id:rows[0].id,deleted:true};
 });
}
