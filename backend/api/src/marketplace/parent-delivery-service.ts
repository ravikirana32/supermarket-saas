import {createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withUserTransaction,withTenantTransaction} from "../tenancy/context.js";
const fail=(message:string,statusCode=409)=>Object.assign(new Error(message),{statusCode});
type Child={tenant_id:string;store_id:string;order_id:string;store_name:string;sequence_number:number};
export async function createMarketplaceDeliveryConsolidation(userId:string,parentOrderId:string,idempotencyKey:string){
 const fingerprint=createHash("sha256").update(JSON.stringify({parentOrderId,idempotencyKey})).digest("hex");
 const parent=await withUserTransaction(userId,async tx=>{
  const rows=await sequelize.query<any>("SELECT p.id,p.status,p.fulfilment_method,c.address FROM marketplace.parent_orders p JOIN marketplace.parent_order_saga_context c ON c.parent_order_id=p.id AND c.user_id=p.user_id WHERE p.id=:parentOrderId AND p.user_id=:userId FOR UPDATE OF p",
   {replacements:{parentOrderId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("MARKETPLACE_ORDER_NOT_FOUND",404);
  if(rows[0].status!=="placed"||rows[0].fulfilment_method!=="delivery")throw fail("MARKETPLACE_ORDER_NOT_READY_FOR_DELIVERY_CONSOLIDATION");
  const existing=await sequelize.query<any>("SELECT id,status,request_fingerprint AS fingerprint FROM marketplace.parent_order_delivery_runs WHERE parent_order_id=:parentOrderId AND user_id=:userId",
   {replacements:{parentOrderId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(existing.length){if(existing[0].fingerprint!==fingerprint)throw fail("MARKETPLACE_DELIVERY_CONSOLIDATION_ALREADY_CREATED");return {existing:existing[0],context:rows[0]};}
  const children=await sequelize.query<Child>("SELECT tenant_id,store_id,order_id,store_name,sequence_number FROM marketplace.parent_order_children WHERE parent_order_id=:parentOrderId AND user_id=:userId ORDER BY sequence_number",
   {replacements:{parentOrderId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(children.length<2)throw fail("MARKETPLACE_DELIVERY_CONSOLIDATION_REQUIRES_MULTIPLE_STORES");
  return {children,context:rows[0]};
 });
 if((parent as any).existing)return {...(parent as any).existing,replayed:true};
 const children=(parent as any).children as Child[],pickupLegs:any[]=[];
 for(const child of children){
  const found=await withTenantTransaction(child.tenant_id,tx=>sequelize.query<any>("SELECT d.id AS \"deliveryId\",d.status,d.assigned_driver_user_id AS \"assignedDriverUserId\",d.slot_id AS \"slotId\",sl.starts_at AS \"slotStartsAt\",sl.ends_at AS \"slotEndsAt\",jsonb_build_object('line1',a.line1,'line2',a.line2,'locality',a.locality,'city',a.city,'district',a.district,'stateCode',a.state_code,'postalCode',a.postal_code,'countryCode',a.country_code,'latitude',a.latitude,'longitude',a.longitude) AS \"pickupAddress\" FROM delivery.deliveries d JOIN store.stores s ON s.id=d.store_id AND s.tenant_id=d.tenant_id LEFT JOIN LATERAL(SELECT * FROM store.store_addresses WHERE tenant_id=s.tenant_id AND store_id=s.id ORDER BY CASE address_type WHEN 'registered' THEN 0 WHEN 'shipping' THEN 1 ELSE 2 END,created_at LIMIT 1)a ON true LEFT JOIN delivery.delivery_slots sl ON sl.id=d.slot_id AND sl.tenant_id=d.tenant_id AND sl.store_id=d.store_id WHERE d.tenant_id=:tenantId AND d.store_id=:storeId AND d.order_id=:orderId LIMIT 1",
   {replacements:{tenantId:child.tenant_id,storeId:child.store_id,orderId:child.order_id},type:QueryTypes.SELECT,transaction:tx}));
  if(!found.length||!found[0].deliveryId)throw fail("MARKETPLACE_CHILD_DELIVERY_NOT_FOUND");
  if(found[0].status!=="queued"||found[0].assignedDriverUserId)throw fail("MARKETPLACE_CHILD_DELIVERY_ALREADY_ASSIGNED_OR_DISPATCHED");
  if(!found[0].pickupAddress?.line1||!found[0].pickupAddress?.city)throw fail("MARKETPLACE_STORE_PICKUP_ADDRESS_REQUIRED");
  pickupLegs.push({...child,...found[0]});
 }
 const scheduled=pickupLegs.filter(x=>x.slotId);
 if(scheduled.length&&scheduled.length!==pickupLegs.length)throw fail("MARKETPLACE_DELIVERY_SLOTS_MUST_BE_SELECTED_FOR_ALL_STORES");
 let slotStart:number|null=null,slotEnd:number|null=null;
 if(scheduled.length){slotStart=Math.max(...scheduled.map(x=>new Date(x.slotStartsAt).getTime()));slotEnd=Math.min(...scheduled.map(x=>new Date(x.slotEndsAt).getTime()));if(!Number.isFinite(slotStart)||!Number.isFinite(slotEnd)||slotStart>=slotEnd)throw fail("MARKETPLACE_DELIVERY_SLOTS_NOT_COORDINATED");}
 const context=(parent as any).context;
 const destination=typeof context.address==="string"?JSON.parse(context.address):context.address;
 let routeSource="slot_sequence",distance:number|null=null,duration:number|null=null,eta:string|null=null;
 const allCoordinates=pickupLegs.every(x=>x.pickupAddress.latitude!==null&&x.pickupAddress.latitude!==undefined&&x.pickupAddress.longitude!==null&&x.pickupAddress.longitude!==undefined&&Number.isFinite(Number(x.pickupAddress.latitude))&&Number.isFinite(Number(x.pickupAddress.longitude)))&&destination?.latitude!==null&&destination?.latitude!==undefined&&destination?.longitude!==null&&destination?.longitude!==undefined&&Number.isFinite(Number(destination.latitude))&&Number.isFinite(Number(destination.longitude));
 const provider=(process.env.DELIVERY_ROUTING_PROVIDER_URL??"").trim();
 if(provider&&allCoordinates){
  const coords=[...pickupLegs.map(x=>x.pickupAddress),destination].map(x=>String(Number(x.longitude))+","+String(Number(x.latitude))).join(";");
  const url=provider.replace(/\/$/,"")+"/route/v1/driving/"+coords+"?overview=false&steps=false&alternatives=false";
  const response=await fetch(url,{headers:{accept:"application/json"},signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw fail("MARKETPLACE_DELIVERY_ROUTE_PROVIDER_FAILED",502);
  const body:any=await response.json(),route=body?.routes?.[0];
  if(body?.code!=="Ok"||!route||!Number.isFinite(route.distance)||!Number.isFinite(route.duration))throw fail("MARKETPLACE_DELIVERY_ROUTE_RESPONSE_INVALID",502);
  distance=Math.round(route.distance);duration=Math.round(route.duration);routeSource="road_route_preview";
  const depart=slotStart??Date.now();if(slotStart!==null&&duration*1000>slotEnd!-slotStart)throw fail("MARKETPLACE_ROUTE_EXCEEDS_COORDINATED_SLOT_WINDOW");
  eta=new Date(depart+duration*1000).toISOString();
 }
 const created=await withUserTransaction(userId,async tx=>{
  const prior=await sequelize.query<any>("SELECT id,status,request_fingerprint AS fingerprint FROM marketplace.parent_order_delivery_runs WHERE parent_order_id=:parentOrderId AND user_id=:userId FOR UPDATE",
   {replacements:{parentOrderId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].fingerprint!==fingerprint)throw fail("MARKETPLACE_DELIVERY_CONSOLIDATION_ALREADY_CREATED");return {...prior[0],replayed:true};}
  const rows=await sequelize.query<any>("INSERT INTO marketplace.parent_order_delivery_runs(parent_order_id,user_id,status,idempotency_key,request_fingerprint,destination_address,pickup_count,route_source,route_distance_meters,route_duration_seconds,estimated_delivery_at) VALUES(:parentOrderId,:userId,'ready_for_dispatch',:key,:fingerprint,CAST(:destination AS jsonb),:count,:source,:distance,:duration,:eta) RETURNING id,status,route_source AS \"routeSource\",route_distance_meters AS \"routeDistanceMeters\",route_duration_seconds AS \"routeDurationSeconds\",estimated_delivery_at AS \"estimatedDeliveryAt\"",
   {replacements:{parentOrderId,userId,key:idempotencyKey,fingerprint,destination:JSON.stringify(destination),count:pickupLegs.length,source:routeSource,distance,duration,eta},type:QueryTypes.SELECT,transaction:tx});
  const run=rows[0];
  for(let i=0;i<pickupLegs.length;i++){const leg=pickupLegs[i];await sequelize.query("INSERT INTO marketplace.parent_order_delivery_legs(run_id,parent_order_id,user_id,tenant_id,store_id,child_order_id,delivery_id,sequence_number,store_name,pickup_address,slot_starts_at,slot_ends_at) VALUES(:runId,:parentOrderId,:userId,:tenantId,:storeId,:orderId,:deliveryId,:sequence,:storeName,CAST(:address AS jsonb),:slotStart,:slotEnd)",
   {replacements:{runId:run.id,parentOrderId,userId,tenantId:leg.tenant_id,storeId:leg.store_id,orderId:leg.order_id,deliveryId:leg.deliveryId,sequence:i+1,storeName:leg.store_name,address:JSON.stringify(leg.pickupAddress),slotStart:leg.slotStartsAt,slotEnd:leg.slotEndsAt},transaction:tx});}
  await sequelize.query("INSERT INTO marketplace.parent_order_delivery_run_events(run_id,parent_order_id,user_id,event_type,metadata) VALUES(:runId,:parentOrderId,:userId,'route_preview_created',CAST(:metadata AS jsonb))",
   {replacements:{runId:run.id,parentOrderId,userId,metadata:JSON.stringify({pickupCount:pickupLegs.length,routeSource,distanceMeters:distance,durationSeconds:duration,estimatedDeliveryAt:eta})},transaction:tx});
  return {...run,replayed:false};
 });
 return {...created,legs:pickupLegs.map((x,i)=>({sequenceNumber:i+1,tenantId:x.tenant_id,storeId:x.store_id,orderId:x.order_id,deliveryId:x.deliveryId,storeName:x.store_name,pickupAddress:x.pickupAddress,slotStartsAt:x.slotStartsAt,slotEndsAt:x.slotEndsAt}))};
}
export async function getMarketplaceDeliveryConsolidation(userId:string,parentOrderId:string){
 return withUserTransaction(userId,async tx=>{
  const runs=await sequelize.query<any>("SELECT id,status,route_source AS \"routeSource\",route_distance_meters AS \"routeDistanceMeters\",route_duration_seconds AS \"routeDurationSeconds\",estimated_delivery_at AS \"estimatedDeliveryAt\",created_at AS \"createdAt\" FROM marketplace.parent_order_delivery_runs WHERE parent_order_id=:parentOrderId AND user_id=:userId",
   {replacements:{parentOrderId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!runs.length)return null;
  const legs=await sequelize.query<any>("SELECT sequence_number AS \"sequenceNumber\",tenant_id AS \"tenantId\",store_id AS \"storeId\",child_order_id AS \"orderId\",delivery_id AS \"deliveryId\",store_name AS \"storeName\",pickup_address AS \"pickupAddress\",slot_starts_at AS \"slotStartsAt\",slot_ends_at AS \"slotEndsAt\" FROM marketplace.parent_order_delivery_legs WHERE run_id=:runId AND user_id=:userId ORDER BY sequence_number",
   {replacements:{runId:runs[0].id,userId},type:QueryTypes.SELECT,transaction:tx});
  return {...runs[0],legs};
 });
}
