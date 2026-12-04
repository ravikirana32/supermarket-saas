import {createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
const fail=(message:string,statusCode=409)=>Object.assign(new Error(message),{statusCode});
async function withUserTransaction<T>(userId:string,work:(tx:any)=>Promise<T>):Promise<T>{return sequelize.transaction(async tx=>{await sequelize.query("SELECT set_config('app.user_id',:userId,true)",{replacements:{userId},transaction:tx});return work(tx);});}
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
 if((parent as any).existing){const current=await getMarketplaceDeliveryConsolidation(userId,parentOrderId);return {...current,replayed:true};}
 const children=(parent as any).children as Child[],pickupLegs:any[]=[];
 for(const child of children){
  const found=await withTenantTransaction(child.tenant_id,tx=>sequelize.query<any>("SELECT d.id AS \"deliveryId\",d.status,d.assigned_driver_user_id AS \"assignedDriverUserId\",d.slot_id AS \"slotId\",sl.starts_at AS \"slotStartsAt\",sl.ends_at AS \"slotEndsAt\",sl.reserved_count AS \"slotReservedCount\",sl.capacity AS \"slotCapacity\",jsonb_build_object('line1',a.line1,'line2',a.line2,'locality',a.locality,'city',a.city,'district',a.district,'stateCode',a.state_code,'postalCode',a.postal_code,'countryCode',a.country_code,'latitude',a.latitude,'longitude',a.longitude) AS \"pickupAddress\" FROM delivery.deliveries d JOIN store.stores s ON s.id=d.store_id AND s.tenant_id=d.tenant_id LEFT JOIN LATERAL(SELECT * FROM store.store_addresses WHERE tenant_id=s.tenant_id AND store_id=s.id ORDER BY CASE address_type WHEN 'registered' THEN 0 WHEN 'shipping' THEN 1 ELSE 2 END,created_at LIMIT 1)a ON true LEFT JOIN delivery.delivery_slots sl ON sl.id=d.slot_id AND sl.tenant_id=d.tenant_id AND sl.store_id=d.store_id WHERE d.tenant_id=:tenantId AND d.store_id=:storeId AND d.order_id=:orderId LIMIT 1",
   {replacements:{tenantId:child.tenant_id,storeId:child.store_id,orderId:child.order_id},type:QueryTypes.SELECT,transaction:tx}));
  if(!found.length||!found[0].deliveryId)throw fail("MARKETPLACE_CHILD_DELIVERY_NOT_FOUND");
  if(found[0].status!=="queued"||found[0].assignedDriverUserId)throw fail("MARKETPLACE_CHILD_DELIVERY_ALREADY_ASSIGNED_OR_DISPATCHED");
  if(found[0].slotId&&(Number(found[0].slotReservedCount)<1||Number(found[0].slotReservedCount)>Number(found[0].slotCapacity)))throw fail("MARKETPLACE_CHILD_DELIVERY_SLOT_RESERVATION_NOT_VALID",409);
  if(!found[0].pickupAddress?.line1||!found[0].pickupAddress?.city)throw fail("MARKETPLACE_STORE_PICKUP_ADDRESS_REQUIRED");
  pickupLegs.push({...child,...found[0]});
 }
 const scheduled=pickupLegs.filter(x=>x.slotId);
 if(scheduled.length&&scheduled.length!==pickupLegs.length)throw fail("MARKETPLACE_DELIVERY_SLOTS_MUST_BE_SELECTED_FOR_ALL_STORES");
 let slotStart:number|null=null,slotEnd:number|null=null;
 if(scheduled.length){slotStart=Math.max(...scheduled.map(x=>new Date(x.slotStartsAt).getTime()));slotEnd=Math.min(...scheduled.map(x=>new Date(x.slotEndsAt).getTime()));if(!Number.isFinite(slotStart)||!Number.isFinite(slotEnd)||slotStart>=slotEnd)throw fail("MARKETPLACE_DELIVERY_SLOTS_NOT_COORDINATED");}
 const context=(parent as any).context;
 const destination=typeof context.address==="string"?JSON.parse(context.address):context.address;
 let routeSource="slot_sequence",distance:number|null=null,duration:number|null=null,eta:string|null=null,routeWarning:string|null=null;
 let routePlan:any={origin:"first_pickup_store",legs:[],destinationEstimatedAt:null};
 const scheduledAll=pickupLegs.every(x=>x.slotId&&x.slotStartsAt&&x.slotEndsAt);
 const chronological=[...pickupLegs].sort((x,y)=>scheduledAll?new Date(x.slotStartsAt).getTime()-new Date(y.slotStartsAt).getTime():x.sequence_number-y.sequence_number);
 const allCoordinates=pickupLegs.every(x=>x.pickupAddress.latitude!==null&&x.pickupAddress.latitude!==undefined&&x.pickupAddress.longitude!==null&&x.pickupAddress.longitude!==undefined&&Number.isFinite(Number(x.pickupAddress.latitude))&&Number.isFinite(Number(x.pickupAddress.longitude)))&&destination?.latitude!==null&&destination?.latitude!==undefined&&destination?.longitude!==null&&destination?.longitude!==undefined&&Number.isFinite(Number(destination.latitude))&&Number.isFinite(Number(destination.longitude));
 const provider=(process.env.DELIVERY_ROUTING_PROVIDER_URL??"").trim();
 const fallback=(warning:string)=>{routeSource="slot_sequence";routeWarning=warning;distance=null;duration=null;eta=null;routePlan={origin:"first_pickup_store",warning,destinationEstimatedAt:null,legs:chronological.map((leg:any,index:number)=>({deliveryId:leg.deliveryId,sequenceNumber:index+1,travelDistanceMeters:null,travelDurationSeconds:null,estimatedArrivalAt:null}))};pickupLegs.splice(0,pickupLegs.length,...chronological);};
 if(!provider)fallback("Road routing provider is not configured; stores remain in published slot/parent order.");
 else if(!allCoordinates)fallback("One or more store or destination coordinates are missing; stores remain in published slot/parent order.");
 else{
  if(!/^https:\/\//i.test(provider)&&!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(provider))throw fail("MARKETPLACE_DELIVERY_ROUTING_PROVIDER_MUST_USE_HTTPS",503);
  const coords=[...pickupLegs.map(x=>x.pickupAddress),destination].map(x=>String(Number(x.longitude))+","+String(Number(x.latitude))).join(";");
  let response:Response;try{response=await fetch(provider.replace(/\/$/,"")+"/table/v1/driving/"+coords+"?annotations=duration,distance",{headers:{accept:"application/json"},signal:AbortSignal.timeout(10000)});}catch{throw fail("MARKETPLACE_DELIVERY_ROUTE_PROVIDER_UNAVAILABLE",502);}
  if(!response.ok)throw fail("MARKETPLACE_DELIVERY_ROUTE_PROVIDER_FAILED",502);
  let body:any;try{body=await response.json();}catch{throw fail("MARKETPLACE_DELIVERY_ROUTE_RESPONSE_INVALID",502);}
  const n=pickupLegs.length,size=n+1,durations=body?.durations,distances=body?.distances;
  if(body?.code!=="Ok"||!Array.isArray(durations)||!Array.isArray(distances)||durations.length!==size||distances.length!==size||durations.some((row:any)=>!Array.isArray(row)||row.length!==size)||distances.some((row:any)=>!Array.isArray(row)||row.length!==size))throw fail("MARKETPLACE_DELIVERY_ROUTE_MATRIX_INVALID",502);
  if(durations.some((row:any)=>row.some((v:any)=>v!==null&&(!Number.isFinite(v)||v<0)))||distances.some((row:any)=>row.some((v:any)=>v!==null&&(!Number.isFinite(v)||v<0))))throw fail("MARKETPLACE_DELIVERY_ROUTE_MATRIX_INVALID",502);
  const first=chronological[0],firstIndex=pickupLegs.indexOf(first),commonStart=scheduledAll?Math.max(...pickupLegs.map(x=>new Date(x.slotStartsAt).getTime())):Date.now(),commonEnd=scheduledAll?Math.min(...pickupLegs.map(x=>new Date(x.slotEndsAt).getTime())):Number.POSITIVE_INFINITY;
  let arrival=commonStart,totalDistance=0,totalDuration=0,current=firstIndex;
  const remaining=new Set(Array.from({length:n},(_,i)=>i).filter(i=>i!==firstIndex));
  const planned:any[]=[{...first,travelDistanceMeters:0,travelDurationSeconds:0,estimatedArrivalAt:scheduledAll?new Date(arrival).toISOString():null}];
  if(scheduledAll&&(!Number.isFinite(commonStart)||commonStart>=commonEnd||arrival>new Date(first.slotEndsAt).getTime()))fallback("The selected delivery windows do not admit a feasible first pickup; published slot order retained.");
  else{
   let feasible=true;
   while(remaining.size&&feasible){
    const candidates=[...remaining].map(index=>{const travel=durations[current][index],meters=distances[current][index],leg=pickupLegs[index],earliest=scheduledAll?new Date(leg.slotStartsAt).getTime():0,latest=scheduledAll?new Date(leg.slotEndsAt).getTime():Number.POSITIVE_INFINITY,arrivalAt=Math.max(arrival+10*60000+(travel??Number.POSITIVE_INFINITY)*1000,earliest);return {index,travel,meters,arrivalAt,feasible:travel!==null&&meters!==null&&arrivalAt<=latest};}).filter(x=>x.feasible).sort((x,y)=>x.travel!-y.travel!||x.meters!-y.meters!);
    if(!candidates.length){feasible=false;break;}
    const next=candidates[0],leg=pickupLegs[next.index];remaining.delete(next.index);totalDistance+=next.meters!;totalDuration+=next.travel!;arrival=next.arrivalAt;planned.push({...leg,travelDistanceMeters:Math.round(next.meters!),travelDurationSeconds:Math.round(next.travel!),estimatedArrivalAt:scheduledAll?new Date(arrival).toISOString():null});current=next.index;
   }
   if(feasible){
    const toDestination=durations[current][n],destinationMeters=distances[current][n];
    if(toDestination===null||destinationMeters===null)feasible=false;
    else{totalDistance+=destinationMeters;totalDuration+=toDestination;const destinationArrival=arrival+10*60000+toDestination*1000;distance=Math.round(totalDistance);duration=Math.round(totalDuration);eta=new Date(destinationArrival).toISOString();routeSource="road_route_optimized";routePlan={origin:"first_pickup_store",legs:planned.map((leg:any,index:number)=>({deliveryId:leg.deliveryId,sequenceNumber:index+1,travelDistanceMeters:leg.travelDistanceMeters,travelDurationSeconds:leg.travelDurationSeconds,estimatedArrivalAt:leg.estimatedArrivalAt})),destinationTravelDistanceMeters:Math.round(destinationMeters),destinationTravelDurationSeconds:Math.round(toDestination),destinationEstimatedAt:eta,drivingDurationSeconds:duration,distanceMeters:distance};pickupLegs.splice(0,pickupLegs.length,...planned);}
   }
   if(!feasible)fallback("Road route could not satisfy every selected store delivery window; published slot order retained.");
  }
 }
 const created=await withUserTransaction(userId,async tx=>{
  const prior=await sequelize.query<any>("SELECT id,status,request_fingerprint AS fingerprint FROM marketplace.parent_order_delivery_runs WHERE parent_order_id=:parentOrderId AND user_id=:userId FOR UPDATE",
   {replacements:{parentOrderId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].fingerprint!==fingerprint)throw fail("MARKETPLACE_DELIVERY_CONSOLIDATION_ALREADY_CREATED");return {...prior[0],replayed:true};}
  const rows=await sequelize.query<any>("INSERT INTO marketplace.parent_order_delivery_runs(parent_order_id,user_id,status,idempotency_key,request_fingerprint,destination_address,pickup_count,route_source,route_distance_meters,route_duration_seconds,estimated_delivery_at,route_warning,route_plan) VALUES(:parentOrderId,:userId,'ready_for_dispatch',:key,:fingerprint,CAST(:destination AS jsonb),:count,:source,:distance,:duration,:eta,:routeWarning,CAST(:routePlan AS jsonb)) RETURNING id,status,route_source AS \"routeSource\",route_distance_meters AS \"routeDistanceMeters\",route_duration_seconds AS \"routeDurationSeconds\",estimated_delivery_at AS \"estimatedDeliveryAt\"",
   {replacements:{parentOrderId,userId,key:idempotencyKey,fingerprint,destination:JSON.stringify(destination),count:pickupLegs.length,source:routeSource,distance,duration,eta,routeWarning,routePlan:JSON.stringify(routePlan)},type:QueryTypes.SELECT,transaction:tx});
  const run=rows[0];
  for(let i=0;i<pickupLegs.length;i++){const leg=pickupLegs[i];await sequelize.query("INSERT INTO marketplace.parent_order_delivery_legs(run_id,parent_order_id,user_id,tenant_id,store_id,child_order_id,delivery_id,sequence_number,store_name,pickup_address,slot_starts_at,slot_ends_at,pickup_slot_id,capacity_reservation_status,travel_distance_meters,travel_duration_seconds,estimated_arrival_at) VALUES(:runId,:parentOrderId,:userId,:tenantId,:storeId,:orderId,:deliveryId,:sequence,:storeName,CAST(:address AS jsonb),:slotStart,:slotEnd,:slotId,:capacityStatus,:travelDistance,:travelDuration,:estimatedArrival)",
   {replacements:{runId:run.id,parentOrderId,userId,tenantId:leg.tenant_id,storeId:leg.store_id,orderId:leg.order_id,deliveryId:leg.deliveryId,sequence:i+1,storeName:leg.store_name,address:JSON.stringify(leg.pickupAddress),slotStart:leg.slotStartsAt,slotEnd:leg.slotEndsAt,slotId:leg.slotId??null,capacityStatus:leg.slotId?"reserved":"not_required",travelDistance:leg.travelDistanceMeters??null,travelDuration:leg.travelDurationSeconds??null,estimatedArrival:leg.estimatedArrivalAt??null},transaction:tx});}
  await sequelize.query("INSERT INTO marketplace.parent_order_delivery_run_events(run_id,parent_order_id,user_id,event_type,metadata) VALUES(:runId,:parentOrderId,:userId,'route_preview_created',CAST(:metadata AS jsonb))",
   {replacements:{runId:run.id,parentOrderId,userId,metadata:JSON.stringify({pickupCount:pickupLegs.length,routeSource,distanceMeters:distance,durationSeconds:duration,estimatedDeliveryAt:eta,routeWarning,routePlan})},transaction:tx});
  return {...run,replayed:false};
 });
 return {...created,routeSource,routeDistanceMeters:distance,routeDurationSeconds:duration,estimatedDeliveryAt:eta,routeWarning,routePlan,legs:pickupLegs.map((x,i)=>({sequenceNumber:i+1,tenantId:x.tenant_id,storeId:x.store_id,orderId:x.order_id,deliveryId:x.deliveryId,storeName:x.store_name,pickupAddress:x.pickupAddress,slotStartsAt:x.slotStartsAt,slotEndsAt:x.slotEndsAt,travelDistanceMeters:x.travelDistanceMeters??null,travelDurationSeconds:x.travelDurationSeconds??null,estimatedArrivalAt:x.estimatedArrivalAt??null}))};
}
export async function getMarketplaceDeliveryConsolidation(userId:string,parentOrderId:string){
 return withUserTransaction(userId,async tx=>{
  const runs=await sequelize.query<any>("SELECT id,status,provider_code AS \"providerCode\",provider_run_id AS \"providerRunId\",tracking_code AS \"trackingCode\",route_source AS \"routeSource\",route_distance_meters AS \"routeDistanceMeters\",route_duration_seconds AS \"routeDurationSeconds\",estimated_delivery_at AS \"estimatedDeliveryAt\",route_warning AS \"routeWarning\",traffic_route_revision AS \"trafficRouteRevision\",traffic_route_source AS \"trafficRouteSource\",traffic_route_duration_seconds AS \"trafficRouteDurationSeconds\",traffic_route_static_duration_seconds AS \"trafficRouteStaticDurationSeconds\",traffic_route_refreshed_at AS \"trafficRouteRefreshedAt\",route_plan AS \"routePlan\",created_at AS \"createdAt\" FROM marketplace.parent_order_delivery_runs WHERE parent_order_id=:parentOrderId AND user_id=:userId",
   {replacements:{parentOrderId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!runs.length)return null;
  const legs=await sequelize.query<any>("SELECT sequence_number AS \"sequenceNumber\",tenant_id AS \"tenantId\",store_id AS \"storeId\",child_order_id AS \"orderId\",delivery_id AS \"deliveryId\",store_name AS \"storeName\",pickup_address AS \"pickupAddress\",slot_starts_at AS \"slotStartsAt\",slot_ends_at AS \"slotEndsAt\",pickup_slot_id AS \"pickupSlotId\",capacity_reservation_status AS \"capacityReservationStatus\",leg_status AS \"legStatus\",carrier_status AS \"carrierStatus\",travel_distance_meters AS \"travelDistanceMeters\",travel_duration_seconds AS \"travelDurationSeconds\",estimated_arrival_at AS \"estimatedArrivalAt\",proof_confirmed_at AS \"proofConfirmedAt\",proof_confirmed_by AS \"proofConfirmedBy\" FROM marketplace.parent_order_delivery_legs WHERE run_id=:runId AND user_id=:userId ORDER BY sequence_number",
   {replacements:{runId:runs[0].id,userId},type:QueryTypes.SELECT,transaction:tx});
  return {...runs[0],legs};
 });
}

function readCarrierField(value:any,path:string){return path.split(".").reduce((current,key)=>current&&typeof current==="object"?current[key]:undefined,value);}
async function readCarrierBody(response:Response){
 const limit=65536,reader=response.body?.getReader();if(!reader)return null;
 const chunks:Uint8Array[]=[];let total=0;
 try{while(true){const item=await reader.read();if(item.done)break;total+=item.value.byteLength;if(total>limit){await reader.cancel();throw fail("MARKETPLACE_CARRIER_RESPONSE_TOO_LARGE",502);}chunks.push(item.value);}}
 finally{reader.releaseLock();}
 if(!total)return null;const merged=new Uint8Array(total);let offset=0;for(const chunk of chunks){merged.set(chunk,offset);offset+=chunk.byteLength;}
 let parsed:any;try{parsed=JSON.parse(new TextDecoder().decode(merged));}catch{throw fail("MARKETPLACE_CARRIER_RESPONSE_INVALID_JSON",502);}
 if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))throw fail("MARKETPLACE_CARRIER_RESPONSE_INVALID_OBJECT",502);
 return parsed;
}
function googleDurationSeconds(value:any){if(typeof value!=="string")return null;const match=value.match(/^([0-9]+(?:\.[0-9]+)?)s$/);if(!match)return null;const seconds=Number(match[1]);return Number.isFinite(seconds)&&seconds>=0?seconds:null;}
export async function refreshMarketplaceDeliveryRoute(userId:string,parentOrderId:string){
 const apiKey=(process.env.GOOGLE_MAPS_ROUTES_API_KEY??"").trim();
 if(!apiKey)return {status:"not_configured"};
 const snapshot=await withUserTransaction(userId,async tx=>{
  const runs=await sequelize.query<any>("SELECT id,status,destination_address AS destination,last_driver_latitude AS \\"latitude\\",last_driver_longitude AS \\"longitude\\",last_driver_location_at AS \\"locationAt\\",traffic_route_refreshed_at AS \\"refreshedAt\\",traffic_route_revision AS \\"revision\\" FROM marketplace.parent_order_delivery_runs WHERE parent_order_id=:parentOrderId AND user_id=:userId FOR UPDATE",
   {replacements:{parentOrderId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!runs.length)throw fail("MARKETPLACE_DELIVERY_CONSOLIDATION_NOT_FOUND",404);
  const run=runs[0];
  if(!["dispatched","in_transit","attention_required"].includes(run.status))return {run,stopped:"run_not_active",legs:[]};
  if(run.latitude===null||run.longitude===null||!run.locationAt)return {run,stopped:"location_unavailable",legs:[]};
  const locationAge=Date.now()-new Date(run.locationAt).getTime();
  if(locationAge<0||locationAge>900000)return {run,stopped:"location_stale",legs:[]};
  if(run.refreshedAt&&Date.now()-new Date(run.refreshedAt).getTime()<180000)return {run,stopped:"throttled",legs:[]};
  const destination=typeof run.destination==="string"?JSON.parse(run.destination):run.destination;
  if(!Number.isFinite(Number(destination?.latitude))||!Number.isFinite(Number(destination?.longitude)))return {run,stopped:"destination_coordinates_missing",legs:[]};
  const legs=await sequelize.query<any>("SELECT id,sequence_number AS \\"sequenceNumber\\",store_name AS \\"storeName\\",pickup_address AS address,slot_ends_at AS \\"slotEndsAt\\" FROM marketplace.parent_order_delivery_legs WHERE run_id=:runId AND user_id=:userId AND leg_status IN ('queued','attention_required') ORDER BY sequence_number",
   {replacements:{runId:run.id,userId},type:QueryTypes.SELECT,transaction:tx});
  return {run,stopped:null,legs};
 });
 if(snapshot.stopped)return {status:snapshot.stopped,revision:snapshot.run.revision??0};
 const destination=typeof snapshot.run.destination==="string"?JSON.parse(snapshot.run.destination):snapshot.run.destination;
 const stops=snapshot.legs.map((leg:any)=>{const address=typeof leg.address==="string"?JSON.parse(leg.address):leg.address;return {...leg,latitude:Number(address?.latitude),longitude:Number(address?.longitude)};});
 if(stops.some((x:any)=>!Number.isFinite(x.latitude)||!Number.isFinite(x.longitude)||Math.abs(x.latitude)>90||Math.abs(x.longitude)>180))return {status:"pickup_coordinates_missing"};
 const endpoint=(process.env.GOOGLE_ROUTES_COMPUTE_URL??"https://routes.googleapis.com/directions/v2:computeRoutes").trim();
 let url:URL;try{url=new URL(endpoint);}catch{throw fail("GOOGLE_ROUTES_ENDPOINT_INVALID",503);}
 if(url.protocol!=="https:"||url.hostname!=="routes.googleapis.com"||url.pathname!=="/directions/v2:computeRoutes")throw fail("GOOGLE_ROUTES_ENDPOINT_NOT_ALLOWED",503);
 const body={origin:{location:{latLng:{latitude:Number(snapshot.run.latitude),longitude:Number(snapshot.run.longitude)}}},destination:{location:{latLng:{latitude:Number(destination.latitude),longitude:Number(destination.longitude)}}},intermediates:stops.map((x:any)=>({location:{latLng:{latitude:x.latitude,longitude:x.longitude}}})),travelMode:"DRIVE",routingPreference:"TRAFFIC_AWARE",departureTime:new Date().toISOString(),computeAlternativeRoutes:false};
 let response:Response,providerBody:any;
 try{response=await fetch(url,{method:"POST",headers:{"content-type":"application/json","x-goog-api-key":apiKey,"x-goog-fieldmask":"routes.distanceMeters,routes.duration,routes.staticDuration,routes.legs.distanceMeters,routes.legs.duration,routes.legs.staticDuration"},body:JSON.stringify(body),signal:AbortSignal.timeout(12000),redirect:"error"});providerBody=await readCarrierBody(response);}
 catch(error:any){throw fail("GOOGLE_ROUTES_PROVIDER_UNAVAILABLE",502);}
 if(!response.ok)throw fail("GOOGLE_ROUTES_PROVIDER_FAILED",502);
 const route=providerBody?.routes?.[0],duration=googleDurationSeconds(route?.duration),staticDuration=googleDurationSeconds(route?.staticDuration);
 if(!route||!Number.isInteger(route.distanceMeters)||route.distanceMeters<0||duration===null||staticDuration===null||!Array.isArray(route.legs)||route.legs.length!==stops.length+1)throw fail("GOOGLE_ROUTES_RESPONSE_INVALID",502);
 const segments=route.legs.map((leg:any)=>({distanceMeters:leg.distanceMeters,trafficDurationSeconds:googleDurationSeconds(leg.duration),staticDurationSeconds:googleDurationSeconds(leg.staticDuration)}));
 if(segments.some((x:any)=>!Number.isInteger(x.distanceMeters)||x.distanceMeters<0||x.trafficDurationSeconds===null||x.staticDurationSeconds===null))throw fail("GOOGLE_ROUTES_LEG_RESPONSE_INVALID",502);
 const now=Date.now();let elapsed=0;
 const stopPlans=stops.map((stop:any,index:number)=>{const segment=segments[index];elapsed+=segment.trafficDurationSeconds;const eta=new Date(now+elapsed*1000).toISOString();return {legId:stop.id,sequenceNumber:stop.sequenceNumber,storeName:stop.storeName,distanceMeters:segment.distanceMeters,trafficDurationSeconds:segment.trafficDurationSeconds,staticDurationSeconds:segment.staticDurationSeconds,estimatedArrivalAt:eta,windowMissed:Boolean(stop.slotEndsAt&&new Date(eta).getTime()>new Date(stop.slotEndsAt).getTime())};});
 const eta=new Date(now+duration*1000).toISOString(),plan={source:"google_routes_traffic_aware",revision:Number(snapshot.run.revision??0)+1,trafficAware:true,trafficDurationSeconds:duration,staticDurationSeconds:staticDuration,distanceMeters:route.distanceMeters,estimatedDeliveryAt:eta,stops:stopPlans,destinationLeg:segments[segments.length-1]};
 return withUserTransaction(userId,async tx=>{
  const runs=await sequelize.query<any>("UPDATE marketplace.parent_order_delivery_runs SET route_source='traffic_aware_reoptimized',route_distance_meters=:distance,route_duration_seconds=:duration,estimated_delivery_at=:eta,traffic_route_revision=traffic_route_revision+1,traffic_route_source='google_routes_traffic_aware',traffic_route_duration_seconds=:duration,traffic_route_static_duration_seconds=:staticDuration,traffic_route_refreshed_at=now(),traffic_route_plan=CAST(:plan AS jsonb),route_plan=CAST(:plan AS jsonb),updated_at=now() WHERE id=:runId AND user_id=:userId RETURNING traffic_route_revision AS \\"revision\\"",
   {replacements:{distance:route.distanceMeters,duration:Math.round(duration),eta,staticDuration:Math.round(staticDuration),plan:JSON.stringify(plan),runId:snapshot.run.id,userId},type:QueryTypes.SELECT,transaction:tx});
  for(const stop of stopPlans)await sequelize.query("UPDATE marketplace.parent_order_delivery_legs SET travel_distance_meters=:distance,travel_duration_seconds=:duration,estimated_arrival_at=:eta,updated_at=now() WHERE id=:legId AND run_id=:runId AND user_id=:userId",
   {replacements:{distance:stop.distanceMeters,duration:Math.round(stop.trafficDurationSeconds),eta:stop.estimatedArrivalAt,legId:stop.legId,runId:snapshot.run.id,userId},transaction:tx});
  await sequelize.query("INSERT INTO marketplace.parent_order_delivery_route_revisions(run_id,parent_order_id,user_id,revision,provider_code,distance_meters,traffic_duration_seconds,static_duration_seconds,estimated_delivery_at,route_plan) VALUES(:runId,:parentOrderId,:userId,:revision,'google_routes_traffic_aware',:distance,:duration,:staticDuration,:eta,CAST(:plan AS jsonb))",
   {replacements:{runId:snapshot.run.id,parentOrderId,userId,revision:runs[0].revision,distance:route.distanceMeters,duration:Math.round(duration),staticDuration:Math.round(staticDuration),eta,plan:JSON.stringify(plan)},transaction:tx});
  await sequelize.query("INSERT INTO marketplace.parent_order_delivery_run_events(run_id,parent_order_id,user_id,event_type,metadata) VALUES(:runId,:parentOrderId,:userId,'traffic_route_refreshed',CAST(:metadata AS jsonb))",
   {replacements:{runId:snapshot.run.id,parentOrderId,userId,metadata:JSON.stringify({revision:runs[0].revision,distanceMeters:route.distanceMeters,trafficDurationSeconds:Math.round(duration),staticDurationSeconds:Math.round(staticDuration),estimatedDeliveryAt:eta,remainingStops:stops.length})},transaction:tx});
  return {status:"refreshed",revision:runs[0].revision,source:"google_routes_traffic_aware",distanceMeters:route.distanceMeters,trafficDurationSeconds:Math.round(duration),staticDurationSeconds:Math.round(staticDuration),estimatedDeliveryAt:eta,stops:stopPlans};
 });
}

export async function dispatchMarketplaceDeliveryRun(userId:string,parentOrderId:string,carrierCode:string){
 const configSet:any=(()=>{try{return JSON.parse(process.env.MARKETPLACE_MULTI_PICKUP_CARRIERS_JSON??"{}");}catch{throw fail("MARKETPLACE_MULTI_PICKUP_CARRIER_CONFIG_INVALID",503);}})();
 const config=configSet[carrierCode];
 if(!config||config.supportsMultiPickup!==true||config.supportsIdempotencyKey!==true||!config.apiKey||!config.baseUrl||!config.createPath)throw fail("MARKETPLACE_MULTI_PICKUP_CARRIER_NOT_CONFIGURED_OR_UNSUPPORTED",503);
 let base:URL;try{base=new URL(config.baseUrl);}catch{throw fail("MARKETPLACE_MULTI_PICKUP_CARRIER_URL_INVALID",503);}
 if(base.protocol!=="https:"||base.username||base.password||String(config.createPath).startsWith("http"))throw fail("MARKETPLACE_MULTI_PICKUP_CARRIER_MUST_USE_HTTPS_RELATIVE_PATH",503);
 const url=new URL(String(config.createPath).replace(/^\//,""),base.toString().replace(/\/$/,"")+"/");
 if(url.origin!==base.origin)throw fail("MARKETPLACE_CARRIER_ENDPOINT_ORIGIN_MISMATCH",503);
 const snapshot=await withUserTransaction(userId,async tx=>{
  const runs=await sequelize.query<any>("SELECT id,status,idempotency_key AS \"idempotencyKey\",provider_run_id AS \"providerRunId\",tracking_code AS \"trackingCode\",destination_address AS destination,route_source AS \"routeSource\",route_distance_meters AS \"routeDistanceMeters\",route_duration_seconds AS \"routeDurationSeconds\",estimated_delivery_at AS \"estimatedDeliveryAt\",route_warning AS \"routeWarning\",route_plan AS \"routePlan\" FROM marketplace.parent_order_delivery_runs WHERE parent_order_id=:parentOrderId AND user_id=:userId FOR UPDATE",
   {replacements:{parentOrderId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!runs.length)throw fail("MARKETPLACE_DELIVERY_CONSOLIDATION_NOT_FOUND",404);
  const run=runs[0];if(run.status==="dispatched"||run.status==="in_transit"||run.status==="delivered")return {run,replayed:true,legs:[]};
  if(run.status!=="ready_for_dispatch")throw fail("MARKETPLACE_DELIVERY_RUN_REQUIRES_RECONCILIATION",409);
  const legs=await sequelize.query<any>("SELECT id AS \"parentLegId\",sequence_number AS \"sequenceNumber\",tenant_id AS \"tenantId\",store_id AS \"storeId\",child_order_id AS \"orderId\",delivery_id AS \"deliveryId\",store_name AS \"storeName\",pickup_address AS address,slot_starts_at AS \"slotStartsAt\",slot_ends_at AS \"slotEndsAt\",pickup_slot_id AS \"pickupSlotId\",capacity_reservation_status AS \"capacityReservationStatus\" FROM marketplace.parent_order_delivery_legs WHERE run_id=:runId AND user_id=:userId ORDER BY sequence_number",
   {replacements:{runId:run.id,userId},type:QueryTypes.SELECT,transaction:tx});
  if(legs.length<2)throw fail("MARKETPLACE_DELIVERY_RUN_PICKUP_LEGS_MISSING");
  for(const leg of legs){
   await sequelize.query("SELECT set_config('app.tenant_id',:tenantId,true)",{replacements:{tenantId:leg.tenantId},transaction:tx});
   const child=await sequelize.query<any>("SELECT id,status,assigned_driver_user_id AS \\"assignedDriverUserId\\",slot_id AS \\"slotId\\",external_carrier_run_id AS \\"externalRunId\\" FROM delivery.deliveries WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:deliveryId FOR UPDATE",
    {replacements:{tenantId:leg.tenantId,storeId:leg.storeId,deliveryId:leg.deliveryId},type:QueryTypes.SELECT,transaction:tx});
   if(!child.length||child[0].status!=="queued"||child[0].assignedDriverUserId||(child[0].externalRunId&&child[0].externalRunId!==run.id))throw fail("MARKETPLACE_CHILD_DELIVERY_NOT_AVAILABLE_FOR_CONSOLIDATED_DISPATCH",409);
   if((child[0].slotId??null)!==(leg.pickupSlotId??null)||((leg.pickupSlotId??null)!==null&&leg.capacityReservationStatus!=="reserved"))throw fail("MARKETPLACE_CHILD_DELIVERY_SLOT_RESERVATION_MISMATCH",409);
   if(leg.pickupSlotId){
    const slots=await sequelize.query<any>("SELECT reserved_count AS \\"reservedCount\\",capacity FROM delivery.delivery_slots WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:slotId FOR UPDATE",
     {replacements:{tenantId:leg.tenantId,storeId:leg.storeId,slotId:leg.pickupSlotId},type:QueryTypes.SELECT,transaction:tx});
    if(!slots.length||Number(slots[0].reservedCount)<1||Number(slots[0].reservedCount)>Number(slots[0].capacity))throw fail("MARKETPLACE_CHILD_DELIVERY_SLOT_CAPACITY_RESERVATION_LOST",409);
   }
   const claimed=await sequelize.query<any>("UPDATE delivery.deliveries SET external_carrier_run_id=:runId,external_carrier_status='dispatch_requested',external_carrier_updated_at=now(),external_carrier_parent_user_id=:parentUserId,external_carrier_parent_leg_id=:parentLegId,updated_at=now() WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:deliveryId AND status='queued' AND assigned_driver_user_id IS NULL AND (external_carrier_run_id IS NULL OR external_carrier_run_id=:runId) RETURNING id",
    {replacements:{runId:run.id,parentUserId:userId,parentLegId:leg.parentLegId,tenantId:leg.tenantId,storeId:leg.storeId,deliveryId:leg.deliveryId},type:QueryTypes.SELECT,transaction:tx});
   if(!claimed.length)throw fail("MARKETPLACE_CHILD_DELIVERY_DISPATCH_CLAIM_FAILED",409);
  }
  await sequelize.query("SELECT set_config('app.tenant_id','',true)",{transaction:tx});
  await sequelize.query("UPDATE marketplace.parent_order_delivery_runs SET status='dispatch_requested',provider_code=:carrier,updated_at=now() WHERE id=:id AND user_id=:userId",
   {replacements:{carrier:carrierCode,id:run.id,userId},transaction:tx});
  await sequelize.query("INSERT INTO marketplace.parent_order_delivery_run_events(run_id,parent_order_id,user_id,event_type,metadata) VALUES(:runId,:parentOrderId,:userId,'carrier_dispatch_requested',CAST(:metadata AS jsonb))",
   {replacements:{runId:run.id,parentOrderId,userId,metadata:JSON.stringify({carrierCode,pickupCount:legs.length})},transaction:tx});
  return {run,legs,replayed:false};
 });
 if(snapshot.replayed)return {runId:snapshot.run.id,status:snapshot.run.status,replayed:true,trackingCode:(snapshot.run as any).trackingCode??null};
 const payload={reference:snapshot.run.id,ownerUserId:userId,pickups:snapshot.legs.map((leg:any)=>({pickupReference:leg.deliveryId,tenantReference:leg.tenantId,storeReference:leg.storeId,storeName:leg.storeName,address:leg.address,slotStart:leg.slotStartsAt,slotEnd:leg.slotEndsAt})),dropoff:snapshot.run.destination,routePreview:{source:snapshot.run.routeSource,distanceMeters:snapshot.run.routeDistanceMeters,durationSeconds:snapshot.run.routeDurationSeconds,estimatedDeliveryAt:snapshot.run.estimatedDeliveryAt,warning:snapshot.run.routeWarning,plan:snapshot.run.routePlan}};
 let response:Response,body:any=null;
 try{
  response=await fetch(url,{method:"POST",headers:{accept:"application/json","content-type":"application/json","authorization":"Bearer "+config.apiKey,"idempotency-key":snapshot.run.id},body:JSON.stringify(payload),signal:AbortSignal.timeout(15000),redirect:"error"});
  body=await readCarrierBody(response);
 }catch(error:any){
  await withUserTransaction(userId,async tx=>{
   await sequelize.query("UPDATE marketplace.parent_order_delivery_runs SET status='outcome_unknown',last_error=:error,updated_at=now() WHERE id=:id AND user_id=:userId",
    {replacements:{error:String(error?.message??"carrier_network_outcome_unknown").slice(0,500),id:snapshot.run.id,userId},transaction:tx});
   await sequelize.query("INSERT INTO marketplace.parent_order_delivery_run_events(run_id,parent_order_id,user_id,event_type,metadata) VALUES(:runId,:parentOrderId,:userId,'carrier_outcome_unknown',CAST(:metadata AS jsonb))",
    {replacements:{runId:snapshot.run.id,parentOrderId,userId,metadata:JSON.stringify({carrierCode,error:String(error?.message??"network_error").slice(0,300)})},transaction:tx});
  });
  return {runId:snapshot.run.id,status:"outcome_unknown",reconcileRequired:true};
 }
 if(!response!.ok){
  const ambiguous=[408,409,425,429].includes(response!.status)||response!.status>=500;
  const status=ambiguous?"outcome_unknown":"attention_required";
  await withUserTransaction(userId,async tx=>{
   await sequelize.query("UPDATE marketplace.parent_order_delivery_runs SET status=:status,last_error=:error,updated_at=now() WHERE id=:id AND user_id=:userId",
    {replacements:{status,error:"carrier_http_"+response!.status,id:snapshot.run.id,userId},transaction:tx});
   await sequelize.query("INSERT INTO marketplace.parent_order_delivery_run_events(run_id,parent_order_id,user_id,event_type,metadata) VALUES(:runId,:parentOrderId,:userId,:eventType,CAST(:metadata AS jsonb))",
    {replacements:{runId:snapshot.run.id,parentOrderId,userId,eventType:ambiguous?"carrier_outcome_unknown":"carrier_rejected",metadata:JSON.stringify({carrierCode,httpStatus:response!.status})},transaction:tx});
   if(!ambiguous){for(const leg of snapshot.legs){await sequelize.query("SELECT set_config('app.tenant_id',:tenantId,true)",{replacements:{tenantId:leg.tenantId},transaction:tx});await sequelize.query("UPDATE delivery.deliveries SET external_carrier_run_id=NULL,external_carrier_status='rejected',external_carrier_parent_user_id=NULL,external_carrier_parent_leg_id=NULL,external_carrier_updated_at=now(),updated_at=now() WHERE tenant_id=:tenantId AND id=:deliveryId AND external_carrier_run_id=:runId AND external_carrier_status='dispatch_requested'",{replacements:{tenantId:leg.tenantId,deliveryId:leg.deliveryId,runId:snapshot.run.id},transaction:tx});}await sequelize.query("SELECT set_config('app.tenant_id','',true)",{transaction:tx});}

  });
  return {runId:snapshot.run.id,status,reconcileRequired:ambiguous,httpStatus:response!.status};
 }
 const fields=config.responseFields??{},providerRunId=String(readCarrierField(body,fields.providerRunId??"shipmentId")??"").trim(),trackingCode=String(readCarrierField(body,fields.trackingCode??"trackingCode")??"").trim();
 const etaValue=readCarrierField(body,fields.estimatedDeliveryAt??"estimatedDeliveryAt");
 if(!providerRunId||providerRunId.length>180||!trackingCode||trackingCode.length>100){
  await withUserTransaction(userId,tx=>sequelize.query("UPDATE marketplace.parent_order_delivery_runs SET status='outcome_unknown',last_error='carrier_success_response_missing_identity',updated_at=now() WHERE id=:id AND user_id=:userId",
   {replacements:{id:snapshot.run.id,userId},transaction:tx}));
  return {runId:snapshot.run.id,status:"outcome_unknown",reconcileRequired:true};
 }
 const eta=etaValue?new Date(String(etaValue)):null;if(eta&&!Number.isFinite(eta.getTime()))throw fail("MARKETPLACE_CARRIER_ETA_INVALID",502);
 await withUserTransaction(userId,async tx=>{
  await sequelize.query("UPDATE marketplace.parent_order_delivery_runs SET status='dispatched',provider_run_id=:providerRunId,tracking_code=:tracking,estimated_delivery_at=COALESCE(:eta,estimated_delivery_at),last_error=NULL,updated_at=now() WHERE id=:id AND user_id=:userId",
   {replacements:{providerRunId,tracking:trackingCode,eta:eta?.toISOString()??null,id:snapshot.run.id,userId},transaction:tx});
  await sequelize.query("INSERT INTO marketplace.parent_order_delivery_run_events(run_id,parent_order_id,user_id,event_type,metadata) VALUES(:runId,:parentOrderId,:userId,'carrier_dispatched',CAST(:metadata AS jsonb))",
   {replacements:{runId:snapshot.run.id,parentOrderId,userId,metadata:JSON.stringify({carrierCode,providerRunId,trackingCode,estimatedDeliveryAt:eta?.toISOString()??null})},transaction:tx});
 });
 return {runId:snapshot.run.id,status:"dispatched",providerRunId,trackingCode,estimatedDeliveryAt:eta?.toISOString()??snapshot.run.estimatedDeliveryAt,replayed:false};
}

async function finalizeMarketplaceCarrierCancellation(userId:string,runId:string,parentOrderId:string,providerRunId:string|null,reason:string){
 return withUserTransaction(userId,async tx=>{
  const runRows=await sequelize.query<any>("SELECT id,status FROM marketplace.parent_order_delivery_runs WHERE id=:runId AND parent_order_id=:parentOrderId AND user_id=:userId FOR UPDATE",
   {replacements:{runId,parentOrderId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!runRows.length)throw fail("MARKETPLACE_DELIVERY_RUN_NOT_FOUND",404);
  if(runRows[0].status==="cancelled")return {runId,status:"cancelled",replayed:true};
  const legs=await sequelize.query<any>("SELECT id,tenant_id AS \\"tenantId\\",delivery_id AS \\"deliveryId\\",leg_status AS \\"legStatus\\" FROM marketplace.parent_order_delivery_legs WHERE run_id=:runId AND user_id=:userId ORDER BY sequence_number FOR UPDATE",
   {replacements:{runId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(legs.some((leg:any)=>["picked_up","in_transit","awaiting_recipient_proof","delivered"].includes(leg.legStatus)))throw fail("MARKETPLACE_DELIVERY_RUN_ALREADY_IN_PROGRESS",409);
  for(const leg of legs){
   await sequelize.query("SELECT set_config('app.tenant_id',:tenantId,true)",{replacements:{tenantId:leg.tenantId},transaction:tx});
   await sequelize.query("UPDATE delivery.deliveries SET external_carrier_run_id=NULL,external_carrier_status='cancelled',external_carrier_parent_user_id=NULL,external_carrier_parent_leg_id=NULL,external_carrier_updated_at=now(),updated_at=now() WHERE tenant_id=:tenantId AND id=:deliveryId AND external_carrier_run_id=:runId",
    {replacements:{tenantId:leg.tenantId,deliveryId:leg.deliveryId,runId},transaction:tx});
  }
  await sequelize.query("SELECT set_config('app.tenant_id','',true)",{transaction:tx});
  await sequelize.query("UPDATE marketplace.parent_order_delivery_legs SET leg_status='queued',carrier_status='cancelled',updated_at=now() WHERE run_id=:runId AND user_id=:userId",
   {replacements:{runId,userId},transaction:tx});
  await sequelize.query("UPDATE marketplace.parent_order_delivery_runs SET status='cancelled',provider_run_id=COALESCE(:providerRunId,provider_run_id),last_error=NULL,updated_at=now() WHERE id=:runId AND user_id=:userId",
   {replacements:{runId,userId,providerRunId},transaction:tx});
  await sequelize.query("INSERT INTO marketplace.parent_order_delivery_run_events(run_id,parent_order_id,user_id,event_type,metadata) VALUES(:runId,:parentOrderId,:userId,'carrier_run_cancelled',CAST(:metadata AS jsonb))",
   {replacements:{runId,parentOrderId,userId,metadata:JSON.stringify({reason,providerRunId})},transaction:tx});
  return {runId,status:"cancelled",replayed:false};
 });
}
export async function cancelMarketplaceDeliveryRun(userId:string,parentOrderId:string,reason:string){
 const snapshot=await withUserTransaction(userId,async tx=>{
  const rows=await sequelize.query<any>("SELECT id,status,provider_code AS \\"providerCode\\",provider_run_id AS \\"providerRunId\\",tracking_code AS \\"trackingCode\\" FROM marketplace.parent_order_delivery_runs WHERE parent_order_id=:parentOrderId AND user_id=:userId FOR UPDATE",
   {replacements:{parentOrderId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("MARKETPLACE_DELIVERY_CONSOLIDATION_NOT_FOUND",404);
  const run=rows[0];
  if(run.status==="cancelled")return {run,replayed:true};
  const legs=await sequelize.query<any>("SELECT leg_status AS \\"legStatus\\" FROM marketplace.parent_order_delivery_legs WHERE run_id=:runId AND user_id=:userId",
   {replacements:{runId:run.id,userId},type:QueryTypes.SELECT,transaction:tx});
  if(legs.some((leg:any)=>["picked_up","in_transit","awaiting_recipient_proof","delivered"].includes(leg.legStatus)))throw fail("MARKETPLACE_DELIVERY_RUN_ALREADY_IN_PROGRESS",409);
  if(!["dispatch_requested","outcome_unknown","dispatched","attention_required"].includes(run.status))throw fail("MARKETPLACE_DELIVERY_RUN_NOT_CANCELLABLE",409);
  return {run,replayed:false};
 });
 if(snapshot.replayed)return {...snapshot.run,replayed:true};
 const configs:any=(()=>{try{return JSON.parse(process.env.MARKETPLACE_MULTI_PICKUP_CARRIERS_JSON??"{}");}catch{throw fail("MARKETPLACE_MULTI_PICKUP_CARRIER_CONFIG_INVALID",503);}})();
 const config=configs[snapshot.run.providerCode];
 if(!config||config.supportsCancellation!==true||config.supportsIdempotencyKey!==true||!config.cancelPath)throw fail("MARKETPLACE_CARRIER_CANCELLATION_NOT_CONFIGURED",409);
 let base:URL;try{base=new URL(config.baseUrl);}catch{throw fail("MARKETPLACE_MULTI_PICKUP_CARRIER_URL_INVALID",503);}
 if(base.protocol!=="https:"||base.username||base.password||String(config.cancelPath).startsWith("http")||!String(config.cancelPath).includes("{reference}"))throw fail("MARKETPLACE_CARRIER_CANCEL_PATH_INVALID",503);
 const reference=snapshot.run.providerRunId??snapshot.run.id;
 const path=String(config.cancelPath).replace("{reference}",encodeURIComponent(reference));
 const url=new URL(path.replace(/^\//,""),base.toString().replace(/\/$/,"")+"/");if(url.origin!==base.origin)throw fail("MARKETPLACE_CARRIER_ENDPOINT_ORIGIN_MISMATCH",503);
 let response:Response,body:any;
 try{response=await fetch(url,{method:"POST",headers:{accept:"application/json","content-type":"application/json","authorization":"Bearer "+config.apiKey,"idempotency-key":snapshot.run.id},body:JSON.stringify({reference,reason:reason.trim()}),signal:AbortSignal.timeout(12000),redirect:"error"});body=await readCarrierBody(response);}
 catch(error:any){
  await withUserTransaction(userId,tx=>sequelize.query("UPDATE marketplace.parent_order_delivery_runs SET status='outcome_unknown',last_error='carrier_cancellation_outcome_unknown',updated_at=now() WHERE id=:runId AND user_id=:userId",{replacements:{runId:snapshot.run.id,userId},transaction:tx}));
  return {runId:snapshot.run.id,status:"outcome_unknown",reconcileRequired:true,error:String(error?.message??"cancel_failed").slice(0,200)};
 }
 if(!response.ok){
  const ambiguous=[408,409,425,429].includes(response.status)||response.status>=500;
  await withUserTransaction(userId,async tx=>{
   await sequelize.query("UPDATE marketplace.parent_order_delivery_runs SET status=:status,last_error=:error,updated_at=now() WHERE id=:runId AND user_id=:userId",
    {replacements:{status:ambiguous?"outcome_unknown":"attention_required",error:"carrier_cancellation_http_"+response.status,runId:snapshot.run.id,userId},transaction:tx});
   await sequelize.query("INSERT INTO marketplace.parent_order_delivery_run_events(run_id,parent_order_id,user_id,event_type,metadata) VALUES(:runId,:parentOrderId,:userId,:eventType,CAST(:metadata AS jsonb))",
    {replacements:{runId:snapshot.run.id,parentOrderId,userId,eventType:ambiguous?"carrier_cancel_outcome_unknown":"carrier_cancel_rejected",metadata:JSON.stringify({httpStatus:response.status,reason})},transaction:tx});
  });
  return {runId:snapshot.run.id,status:ambiguous?"outcome_unknown":"attention_required",reconcileRequired:ambiguous,httpStatus:response.status};
 }
 const fields=config.responseFields??{},providerRunId=String(readCarrierField(body,fields.providerRunId??"shipmentId")??snapshot.run.providerRunId??"").trim(),status=String(readCarrierField(body,fields.status??"status")??"").trim().toLowerCase();
 if(!["cancelled","canceled","voided"].includes(status)||(snapshot.run.providerRunId&&providerRunId!==snapshot.run.providerRunId)){
  await withUserTransaction(userId,tx=>sequelize.query("UPDATE marketplace.parent_order_delivery_runs SET status='outcome_unknown',last_error='carrier_cancellation_response_unconfirmed',updated_at=now() WHERE id=:runId AND user_id=:userId",{replacements:{runId:snapshot.run.id,userId},transaction:tx}));
  return {runId:snapshot.run.id,status:"outcome_unknown",reconcileRequired:true,providerStatus:status||null};
 }
 return finalizeMarketplaceCarrierCancellation(userId,snapshot.run.id,parentOrderId,providerRunId,"provider_confirmed:"+reason);
}

export async function reconcileMarketplaceDeliveryRun(userId:string,parentOrderId:string){
 const snapshot=await withUserTransaction(userId,async tx=>{
  const rows=await sequelize.query<any>("SELECT id,status,provider_code AS \"providerCode\",provider_run_id AS \"providerRunId\",tracking_code AS \"trackingCode\",idempotency_key AS \"idempotencyKey\" FROM marketplace.parent_order_delivery_runs WHERE parent_order_id=:parentOrderId AND user_id=:userId FOR UPDATE",
   {replacements:{parentOrderId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("MARKETPLACE_DELIVERY_CONSOLIDATION_NOT_FOUND",404);
  const run=rows[0];if(["dispatched","in_transit","delivered"].includes(run.status))return {run,replayed:true};
  if(!["outcome_unknown","dispatch_requested"].includes(run.status))throw fail("MARKETPLACE_DELIVERY_RUN_NOT_RECONCILABLE");
  return {run,replayed:false};
 });
 if(snapshot.replayed)return {...snapshot.run,replayed:true};
 const configs:any=(()=>{try{return JSON.parse(process.env.MARKETPLACE_MULTI_PICKUP_CARRIERS_JSON??"{}");}catch{throw fail("MARKETPLACE_MULTI_PICKUP_CARRIER_CONFIG_INVALID",503);}})();
 const config=configs[snapshot.run.providerCode];if(!config?.lookupPath)throw fail("MARKETPLACE_CARRIER_LOOKUP_NOT_CONFIGURED",409);
 let base:URL;try{base=new URL(config.baseUrl);}catch{throw fail("MARKETPLACE_MULTI_PICKUP_CARRIER_URL_INVALID",503);}
 if(base.protocol!=="https:"||base.username||base.password||String(config.lookupPath).startsWith("http")||!String(config.lookupPath).includes("{reference}"))throw fail("MARKETPLACE_CARRIER_LOOKUP_PATH_INVALID",503);
 const path=String(config.lookupPath).replace("{reference}",encodeURIComponent(snapshot.run.providerRunId??snapshot.run.id));
 const url=new URL(path.replace(/^\//,""),base.toString().replace(/\/$/,"")+"/");if(url.origin!==base.origin)throw fail("MARKETPLACE_CARRIER_ENDPOINT_ORIGIN_MISMATCH",503);
 let response:Response,body:any;
 try{response=await fetch(url,{method:"GET",headers:{accept:"application/json","authorization":"Bearer "+config.apiKey},signal:AbortSignal.timeout(12000),redirect:"error"});body=await readCarrierBody(response);}
 catch(error:any){return {runId:snapshot.run.id,status:"outcome_unknown",reconcileRequired:true,error:String(error?.message??"lookup_failed").slice(0,200)};}
 if(response!.status===404)return {runId:snapshot.run.id,status:"outcome_unknown",reconcileRequired:true,providerNotFound:true};
 if(!response!.ok)return {runId:snapshot.run.id,status:"outcome_unknown",reconcileRequired:true,httpStatus:response!.status};
 const fields=config.responseFields??{},providerRunId=String(readCarrierField(body,fields.providerRunId??"shipmentId")??snapshot.run.providerRunId??"").trim();
 const trackingCode=String(readCarrierField(body,fields.trackingCode??"trackingCode")??snapshot.run.trackingCode??"").trim();
 const providerStatus=String(readCarrierField(body,fields.status??"status")??"").trim().toLowerCase();
 const configuredMap=config.statusMap??{},mapped=configuredMap[providerStatus]??({"created":"dispatched","accepted":"dispatched","booked":"dispatched","picked_up":"in_transit","collected":"in_transit","in_transit":"in_transit","out_for_delivery":"in_transit","delivered":"attention_required","failed":"attention_required","cancelled":"cancelled","canceled":"cancelled","voided":"cancelled","returned":"attention_required"} as Record<string,string>)[providerStatus];
 if(!providerRunId||providerRunId.length>180||!trackingCode||trackingCode.length>100||typeof mapped!=="string"||!["dispatched","in_transit","attention_required","cancelled"].includes(mapped))throw fail("MARKETPLACE_CARRIER_RECONCILIATION_RESPONSE_INVALID",502);
 const etaValue=readCarrierField(body,fields.estimatedDeliveryAt??"estimatedDeliveryAt"),eta=etaValue?new Date(String(etaValue)):null;
 if(eta&&!Number.isFinite(eta.getTime()))throw fail("MARKETPLACE_CARRIER_ETA_INVALID",502);
 const reason=providerStatus==="delivered"?"carrier_reported_delivered_recipient_proof_pending":providerStatus;
 if(mapped==="cancelled")return finalizeMarketplaceCarrierCancellation(userId,snapshot.run.id,parentOrderId,providerRunId,"provider_reconciled_cancelled");
 await withUserTransaction(userId,async tx=>{
  await sequelize.query("UPDATE marketplace.parent_order_delivery_runs SET status=:status,provider_run_id=:providerRunId,tracking_code=:tracking,estimated_delivery_at=COALESCE(:eta,estimated_delivery_at),last_error=:error,updated_at=now() WHERE id=:id AND user_id=:userId",
   {replacements:{status:mapped,providerRunId,tracking:trackingCode,eta:eta?.toISOString()??null,error:mapped==="attention_required"?reason:null,id:snapshot.run.id,userId},transaction:tx});
  await sequelize.query("INSERT INTO marketplace.parent_order_delivery_run_events(run_id,parent_order_id,user_id,event_type,metadata) VALUES(:runId,:parentOrderId,:userId,'carrier_reconciled',CAST(:metadata AS jsonb))",
   {replacements:{runId:snapshot.run.id,parentOrderId,userId,metadata:JSON.stringify({providerStatus,mappedStatus:mapped,providerRunId,trackingCode,eta:eta?.toISOString()??null,recipientProofRequired:providerStatus==="delivered"})},transaction:tx});
 });
 return {runId:snapshot.run.id,status:mapped,providerStatus,providerRunId,trackingCode,estimatedDeliveryAt:eta?.toISOString()??null,recipientProofRequired:providerStatus==="delivered",reconciled:true};
}

export async function applyMarketplaceCarrierWebhook(carrierCode:string,input:{runId:string;userId:string;eventId:string;trackingCode:string;providerRunId?:string|null;status:string;pickupReference?:string|null;note?:string|null;occurredAt?:string|null;location?:{latitude:number;longitude:number;capturedAt?:string|null}|null}){
 if(!/^[A-Za-z0-9._:/-]{1,180}$/.test(input.eventId)||input.eventId.trim()!==input.eventId)throw fail("MARKETPLACE_CARRIER_EVENT_ID_INVALID",400);
 const rawStatus=input.status.trim().toLowerCase(),mapped=({"created":"dispatched","accepted":"dispatched","booked":"dispatched","picked_up":"picked_up","collected":"picked_up","in_transit":"in_transit","out_for_delivery":"in_transit","delivered":"delivered","failed":"attention_required","cancelled":"attention_required","returned":"attention_required"} as Record<string,string>)[rawStatus];
 if(!mapped)throw fail("MARKETPLACE_CARRIER_STATUS_UNSUPPORTED",422);
 const eventTime=input.occurredAt?new Date(input.occurredAt):new Date();if(!Number.isFinite(eventTime.getTime())||eventTime.getTime()>Date.now()+300000||eventTime.getTime()<Date.now()-2592000000)throw fail("MARKETPLACE_CARRIER_EVENT_TIME_INVALID",400);
 const payloadHash=createHash("sha256").update(JSON.stringify({...input,occurredAt:input.occurredAt??null})).digest("hex");
 const central=await withUserTransaction(input.userId,async tx=>{
  const rows=await sequelize.query<any>("SELECT id,parent_order_id AS \"parentOrderId\",status,provider_code AS \"providerCode\",provider_run_id AS \"providerRunId\",tracking_code AS \"trackingCode\" FROM marketplace.parent_order_delivery_runs WHERE id=:runId AND user_id=:userId FOR UPDATE",
   {replacements:{runId:input.runId,userId:input.userId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("MARKETPLACE_DELIVERY_RUN_NOT_FOUND",404);const run=rows[0];
  if(run.providerCode!==carrierCode)throw fail("MARKETPLACE_CARRIER_RUN_IDENTITY_MISMATCH",409);
  if(run.trackingCode&&run.trackingCode!==input.trackingCode)throw fail("MARKETPLACE_CARRIER_TRACKING_IDENTITY_MISMATCH",409);
  if(run.providerRunId&&input.providerRunId&&run.providerRunId!==input.providerRunId)throw fail("MARKETPLACE_CARRIER_PROVIDER_RUN_ID_MISMATCH",409);
  const old=await sequelize.query<any>("SELECT payload_hash,metadata->>'occurredAt' AS occurred_at FROM marketplace.parent_order_delivery_carrier_events WHERE carrier_code=:carrierCode AND event_id=:eventId",
   {replacements:{carrierCode,eventId:input.eventId},type:QueryTypes.SELECT,transaction:tx});
  const duplicate=old.length>0;if(duplicate&&old[0].payload_hash!==payloadHash)throw fail("MARKETPLACE_CARRIER_EVENT_ID_CONFLICT",409);const occurredAt=duplicate&&old[0].occurred_at?new Date(old[0].occurred_at):eventTime;
  const legStatus=mapped==="picked_up"?"picked_up":mapped==="in_transit"?"in_transit":mapped==="delivered"?"awaiting_recipient_proof":mapped==="attention_required"?"attention_required":"queued";
  let nextStatus:string=run.status;
  if(!duplicate){
   if(input.pickupReference){
    const legRows=await sequelize.query<any>("SELECT id,carrier_occurred_at AS \"carrierOccurredAt\" FROM marketplace.parent_order_delivery_legs WHERE run_id=:runId AND user_id=:userId AND delivery_id=:deliveryId FOR UPDATE",
     {replacements:{runId:run.id,userId:input.userId,deliveryId:input.pickupReference},type:QueryTypes.SELECT,transaction:tx});
    if(!legRows.length)throw fail("MARKETPLACE_CARRIER_PICKUP_REFERENCE_UNKNOWN",404);
    if(!legRows[0].carrierOccurredAt||new Date(legRows[0].carrierOccurredAt).getTime()<=occurredAt.getTime())
     await sequelize.query("UPDATE marketplace.parent_order_delivery_legs SET leg_status=:legStatus,carrier_status=:carrierStatus,carrier_occurred_at=:occurredAt,updated_at=now() WHERE id=:id AND user_id=:userId",
      {replacements:{legStatus,carrierStatus:rawStatus,occurredAt:occurredAt.toISOString(),id:legRows[0].id,userId:input.userId},transaction:tx});
   }else if(mapped!=="dispatched"){
    await sequelize.query("UPDATE marketplace.parent_order_delivery_legs SET leg_status=:legStatus,carrier_status=:carrierStatus,carrier_occurred_at=:occurredAt,updated_at=now() WHERE run_id=:runId AND user_id=:userId AND (carrier_occurred_at IS NULL OR carrier_occurred_at<=:occurredAt)",
     {replacements:{legStatus,carrierStatus:rawStatus,occurredAt:occurredAt.toISOString(),runId:run.id,userId:input.userId},transaction:tx});
   }
   await sequelize.query("INSERT INTO marketplace.parent_order_delivery_carrier_events(run_id,parent_order_id,user_id,carrier_code,event_id,payload_hash,provider_status,normalized_status,metadata) VALUES(:runId,:parentOrderId,:userId,:carrierCode,:eventId,:hash,:providerStatus,:normalizedStatus,CAST(:metadata AS jsonb))",
    {replacements:{runId:run.id,parentOrderId:run.parentOrderId,userId:input.userId,carrierCode,eventId:input.eventId,hash:payloadHash,providerStatus:rawStatus,normalizedStatus:legStatus,metadata:JSON.stringify({trackingCode:input.trackingCode,providerRunId:input.providerRunId??null,pickupReference:input.pickupReference??null,note:input.note??null,occurredAt:occurredAt.toISOString(),recipientProofRequired:mapped==="delivered"})},transaction:tx});
   const summary=await sequelize.query<any>("SELECT COUNT(*) FILTER(WHERE leg_status='awaiting_recipient_proof')::int AS proofPending,COUNT(*) FILTER(WHERE leg_status='attention_required')::int AS attention,COUNT(*) FILTER(WHERE leg_status IN ('picked_up','in_transit'))::int AS moving FROM marketplace.parent_order_delivery_legs WHERE run_id=:runId AND user_id=:userId",
    {replacements:{runId:run.id,userId:input.userId},type:QueryTypes.SELECT,transaction:tx});
   nextStatus=summary[0].attention>0||summary[0].proofPending>0?"attention_required":summary[0].moving>0?"in_transit":"dispatched";
   await sequelize.query("UPDATE marketplace.parent_order_delivery_runs SET status=:status,provider_run_id=COALESCE(:providerRunId,provider_run_id),tracking_code=COALESCE(tracking_code,:trackingCode),last_error=:lastError,updated_at=now() WHERE id=:runId AND user_id=:userId",
    {replacements:{status:nextStatus,providerRunId:input.providerRunId??null,trackingCode:input.trackingCode,lastError:mapped==="delivered"?"carrier_reported_delivered_recipient_proof_pending":mapped==="attention_required"?(input.note??rawStatus):null,runId:run.id,userId:input.userId},transaction:tx});
   await sequelize.query("INSERT INTO marketplace.parent_order_delivery_run_events(run_id,parent_order_id,user_id,event_type,metadata) VALUES(:runId,:parentOrderId,:userId,'carrier_webhook_applied',CAST(:metadata AS jsonb))",
    {replacements:{runId:run.id,parentOrderId:run.parentOrderId,userId:input.userId,metadata:JSON.stringify({carrierCode,eventId:input.eventId,providerStatus:rawStatus,normalizedStatus:legStatus,nextStatus,recipientProofRequired:mapped==="delivered"})},transaction:tx});
  }
let locationUpdated=false;
  if(!duplicate&&input.location){
   const latitude=Number(input.location.latitude),longitude=Number(input.location.longitude),locationTime=input.location.capturedAt?new Date(input.location.capturedAt):eventTime;
   if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180||!Number.isFinite(locationTime.getTime())||locationTime.getTime()>Date.now()+120000)throw fail("MARKETPLACE_CARRIER_LOCATION_INVALID",400);
   if(locationTime.getTime()>=Date.now()-900000){
    const updated=await sequelize.query<any>("UPDATE marketplace.parent_order_delivery_runs SET last_driver_latitude=:latitude,last_driver_longitude=:longitude,last_driver_location_at=:locationTime,updated_at=now() WHERE id=:runId AND user_id=:userId AND (last_driver_location_at IS NULL OR last_driver_location_at<=:locationTime) RETURNING id",
     {replacements:{latitude,longitude,locationTime:locationTime.toISOString(),runId:run.id,userId:input.userId},type:QueryTypes.SELECT,transaction:tx});
    locationUpdated=updated.length>0;
   }
  }
  const legs=await sequelize.query<any>("SELECT id AS \"parentLegId\",user_id AS \"parentUserId\",tenant_id AS \"tenantId\",store_id AS \"storeId\",child_order_id AS \"orderId\",delivery_id AS \"deliveryId\",leg_status AS \"legStatus\" FROM marketplace.parent_order_delivery_legs WHERE run_id=:runId AND user_id=:userId AND leg_status<>'queued'",
   {replacements:{runId:run.id,userId:input.userId},type:QueryTypes.SELECT,transaction:tx});
  return {runId:run.id,parentOrderId:run.parentOrderId,status:nextStatus,duplicate,occurredAt:occurredAt.toISOString(),locationUpdated,legs};
 });
 const occurredAt=new Date(central.occurredAt);
 for(const leg of central.legs){
  const metadata={runId:central.runId,eventId:input.eventId,carrierCode,providerStatus:rawStatus,trackingCode:input.trackingCode,providerRunId:input.providerRunId??null,note:input.note??null};
  await withTenantTransaction(leg.tenantId,async tx=>{
   const old=await sequelize.query<any>("SELECT payload_hash AS \"payloadHash\" FROM delivery.external_carrier_events WHERE tenant_id=:tenantId AND delivery_id=:deliveryId AND event_id=:eventId",
    {replacements:{tenantId:leg.tenantId,deliveryId:leg.deliveryId,eventId:input.eventId},type:QueryTypes.SELECT,transaction:tx});
   if(old.length){if(old[0].payloadHash!==payloadHash)throw fail("DELIVERY_EXTERNAL_CARRIER_EVENT_CONFLICT",409);return;}
   const current=await sequelize.query<any>("SELECT external_carrier_updated_at AS \"updatedAt\" FROM delivery.deliveries WHERE tenant_id=:tenantId AND store_id=:storeId AND order_id=:orderId AND id=:deliveryId FOR UPDATE",
    {replacements:{tenantId:leg.tenantId,storeId:leg.storeId,orderId:leg.orderId,deliveryId:leg.deliveryId},type:QueryTypes.SELECT,transaction:tx});
   if(!current.length)throw fail("DELIVERY_EXTERNAL_CARRIER_SYNC_DELIVERY_NOT_FOUND",404);
   const stale=current[0].updatedAt&&new Date(current[0].updatedAt).getTime()>occurredAt.getTime();
   if(!stale)await sequelize.query("UPDATE delivery.deliveries SET external_carrier_run_id=:runId,external_carrier_status=:status,external_carrier_tracking_code=:tracking,external_carrier_updated_at=:occurredAt,external_carrier_parent_user_id=:parentUserId,external_carrier_parent_leg_id=:parentLegId,updated_at=now() WHERE tenant_id=:tenantId AND id=:deliveryId",
    {replacements:{runId:central.runId,status:leg.legStatus,tracking:input.trackingCode,occurredAt:occurredAt.toISOString(),parentUserId:leg.parentUserId,parentLegId:leg.parentLegId,tenantId:leg.tenantId,deliveryId:leg.deliveryId},transaction:tx});
   await sequelize.query("INSERT INTO delivery.external_carrier_events(tenant_id,delivery_id,run_id,event_id,payload_hash,external_status,metadata,occurred_at) VALUES(:tenantId,:deliveryId,:runId,:eventId,:hash,:status,CAST(:metadata AS jsonb),:occurredAt)",
    {replacements:{tenantId:leg.tenantId,deliveryId:leg.deliveryId,runId:central.runId,eventId:input.eventId,hash:payloadHash,status:leg.legStatus,metadata:JSON.stringify({...metadata,stale:Boolean(stale)}),occurredAt:occurredAt.toISOString()},transaction:tx});
   if(!stale)await sequelize.query("INSERT INTO delivery.delivery_events(tenant_id,delivery_id,event_type,note) VALUES(:tenantId,:deliveryId,'carrier_status_update',:note)",
    {replacements:{tenantId:leg.tenantId,deliveryId:leg.deliveryId,note:("External carrier "+leg.legStatus+" · "+input.trackingCode).slice(0,500)},transaction:tx});
  });
 }
 let trafficRouteRefresh:any=null;
 if(central.locationUpdated){try{trafficRouteRefresh=await refreshMarketplaceDeliveryRoute(input.userId,central.parentOrderId);}catch(error:any){trafficRouteRefresh={status:"unavailable",reason:String(error?.message??"traffic_route_refresh_failed").slice(0,200)};await withUserTransaction(input.userId,tx=>sequelize.query("INSERT INTO marketplace.parent_order_delivery_run_events(run_id,parent_order_id,user_id,event_type,metadata) VALUES(:runId,:parentOrderId,:userId,'traffic_route_refresh_failed',CAST(:metadata AS jsonb))",{replacements:{runId:central.runId,parentOrderId:central.parentOrderId,userId:input.userId,metadata:JSON.stringify({reason:trafficRouteRefresh.reason})},transaction:tx}));}}
 return {runId:central.runId,status:central.status,duplicate:central.duplicate,legsSynchronized:central.legs.length,recipientProofRequired:mapped==="delivered",trafficRouteRefresh};
}
