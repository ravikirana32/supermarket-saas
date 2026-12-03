import {createHash,createHmac,randomUUID} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {assertPickupSlotWindowAvailable} from "../commerce/store-pickup-availability-service.js";
const fail=(message:string,statusCode=409)=>Object.assign(new Error(message),{statusCode});
type Slot={childOrderId:string;slotStartsAt:string;slotEndsAt:string};
type Child={tenant_id:string;store_id:string;order_id:string;store_name:string;sequence_number:number};
function pickupSecret(){const value=(process.env.MARKETPLACE_PICKUP_CODE_SECRET??process.env.JWT_SECRET??"").trim();if(value.length<32)throw fail("MARKETPLACE_PICKUP_CODE_SECRET_NOT_CONFIGURED",503);return value;}
function pickupCode(secret:string,userId:string,runId:string,legId:string){return createHmac("sha256",secret).update(userId+":"+runId+":"+legId).digest("hex").slice(0,8).toUpperCase();}
function withUserTransaction<T>(userId:string,work:(tx:any)=>Promise<T>){return sequelize.transaction(async tx=>{await sequelize.query("SELECT set_config('app.user_id',:userId,true)",{replacements:{userId},transaction:tx});return work(tx);});}
function slotMillis(slot:Slot){const start=new Date(slot.slotStartsAt).getTime(),end=new Date(slot.slotEndsAt).getTime();if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||end-start<15*60000||end-start>120*60000)throw fail("MARKETPLACE_PICKUP_SLOT_DURATION_INVALID",400);if(start<Date.now()+5*60000||start>Date.now()+7*86400000)throw fail("MARKETPLACE_PICKUP_SLOT_OUTSIDE_BOOKING_WINDOW",400);return {start,end};}

type PickupRoutePlan={source:"road_route_optimized"|"slot_sequence";distanceMeters:number|null;durationSeconds:number|null;warning:string|null;legs:Array<{childOrderId:string;sequenceNumber:number;travelDistanceMeters:number|null;travelDurationSeconds:number|null;estimatedArrivalAt:string}>};
async function optimizePickupStops(details:any[],startLocation?:{latitude:number;longitude:number}):Promise<{ordered:any[];route:PickupRoutePlan}>{
 const chronological=[...details].sort((a,b)=>new Date(a.slot.slotStartsAt).getTime()-new Date(b.slot.slotStartsAt).getTime());
 const provider=(process.env.DELIVERY_ROUTING_PROVIDER_URL??"").trim();
 const coordinates=chronological.every(x=>x.pickupAddress?.latitude!==null&&x.pickupAddress?.latitude!==undefined&&x.pickupAddress?.longitude!==null&&x.pickupAddress?.longitude!==undefined&&Number.isFinite(Number(x.pickupAddress.latitude))&&Number.isFinite(Number(x.pickupAddress.longitude)));
 const validStart=!!startLocation&&Number.isFinite(startLocation.latitude)&&Number.isFinite(startLocation.longitude)&&Math.abs(startLocation.latitude)<=90&&Math.abs(startLocation.longitude)<=180;
 if(!provider||!coordinates||(startLocation&&!validStart))return {ordered:chronological,route:{source:"slot_sequence",distanceMeters:null,durationSeconds:null,warning:!provider?"Road routing provider is not configured; slots remain in chronological order.":!coordinates?"One or more stores lack valid GPS coordinates; slots remain in chronological order.":"The supplied starting location is invalid; chronological slot order retained.",legs:chronological.map((x,i)=>({childOrderId:x.order_id,sequenceNumber:i+1,travelDistanceMeters:null,travelDurationSeconds:null,estimatedArrivalAt:x.slot.slotStartsAt}))}};
 if(!/^https:\/\//i.test(provider)&&!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(provider))throw fail("MARKETPLACE_PICKUP_ROUTING_PROVIDER_MUST_USE_HTTPS",503);
 const point=(x:any)=>String(Number(x.longitude))+","+String(Number(x.latitude));
 const coords=[...(validStart?[point({longitude:startLocation!.longitude,latitude:startLocation!.latitude})]:[]),...chronological.map(x=>point(x.pickupAddress))].join(";");
 let response:Response;try{response=await fetch(provider.replace(/\/$/,"")+"/table/v1/driving/"+coords+"?annotations=duration,distance",{headers:{accept:"application/json"},signal:AbortSignal.timeout(10000)});}catch{throw fail("MARKETPLACE_PICKUP_ROUTING_PROVIDER_UNAVAILABLE",502);}
 if(!response.ok)throw fail("MARKETPLACE_PICKUP_ROUTING_PROVIDER_FAILED",502);
 let body:any;try{body=await response.json();}catch{throw fail("MARKETPLACE_PICKUP_ROUTING_RESPONSE_INVALID",502);}
 const n=chronological.length,offset=validStart?1:0,size=n+offset,durations=body?.durations,distances=body?.distances;
 if(body?.code!=="Ok"||!Array.isArray(durations)||!Array.isArray(distances)||durations.length!==size||distances.length!==size||durations.some((row:any)=>!Array.isArray(row)||row.length!==size)||distances.some((row:any)=>!Array.isArray(row)||row.length!==size))throw fail("MARKETPLACE_PICKUP_ROUTING_MATRIX_INVALID",502);
 if(durations.some((row:any)=>row.some((v:any)=>v!==null&&(!Number.isFinite(v)||v<0)))||distances.some((row:any)=>row.some((v:any)=>v!==null&&(!Number.isFinite(v)||v<0))))throw fail("MARKETPLACE_PICKUP_ROUTING_MATRIX_INVALID",502);
 const remaining=new Set(Array.from({length:n-1},(_,i)=>i+1)),order=[0],legs:any[]=[];let current=offset,arrival:number,totalDistance=0,totalDuration=0;
 if(validStart){const travel=durations[0][1],distance=distances[0][1];if(travel===null||distance===null)return {ordered:chronological,route:{source:"slot_sequence",distanceMeters:null,durationSeconds:null,warning:"Routing provider cannot reach the first pickup from the supplied origin; chronological order retained.",legs:chronological.map((x,i)=>({childOrderId:x.order_id,sequenceNumber:i+1,travelDistanceMeters:null,travelDurationSeconds:null,estimatedArrivalAt:x.slot.slotStartsAt}))}};arrival=Math.max(Date.now()+travel*1000,new Date(chronological[0].slot.slotStartsAt).getTime());if(arrival>new Date(chronological[0].slot.slotEndsAt).getTime())return {ordered:chronological,route:{source:"slot_sequence",distanceMeters:null,durationSeconds:null,warning:"The supplied origin cannot reach the first pickup within its published window; chronological order retained.",legs:chronological.map((x,i)=>({childOrderId:x.order_id,sequenceNumber:i+1,travelDistanceMeters:null,travelDurationSeconds:null,estimatedArrivalAt:x.slot.slotStartsAt}))}};totalDistance=Math.round(distance);totalDuration=Math.round(travel);legs.push({childOrderId:chronological[0].order_id,sequenceNumber:1,travelDistanceMeters:Math.round(distance),travelDurationSeconds:Math.round(travel),estimatedArrivalAt:new Date(arrival).toISOString()});}
 else{arrival=new Date(chronological[0].slot.slotStartsAt).getTime();legs.push({childOrderId:chronological[0].order_id,sequenceNumber:1,travelDistanceMeters:0,travelDurationSeconds:0,estimatedArrivalAt:new Date(arrival).toISOString()});}
 while(remaining.size){const candidates=[...remaining].map(index=>{const node=index+offset,travel=durations[current][node],distance=distances[current][node],slot=chronological[index].slot,eta=arrival+10*60000+(travel??Number.POSITIVE_INFINITY)*1000,planned=Math.max(eta,new Date(slot.slotStartsAt).getTime());return {index,node,travel,distance,eta:planned,feasible:travel!==null&&distance!==null&&planned<=new Date(slot.slotEndsAt).getTime()};}).filter(x=>x.feasible).sort((a,b)=>a.travel!-b.travel!||a.distance!-b.distance!);
 if(!candidates.length)return {ordered:chronological,route:{source:"slot_sequence",distanceMeters:null,durationSeconds:null,warning:"Road route could not satisfy every published pickup window; chronological slot order retained.",legs:chronological.map((x,i)=>({childOrderId:x.order_id,sequenceNumber:i+1,travelDistanceMeters:null,travelDurationSeconds:null,estimatedArrivalAt:x.slot.slotStartsAt}))}};
 const next=candidates[0];order.push(next.index);remaining.delete(next.index);totalDistance+=next.distance!;totalDuration+=next.travel!;arrival=next.eta;legs.push({childOrderId:chronological[next.index].order_id,sequenceNumber:order.length,travelDistanceMeters:Math.round(next.distance!),travelDurationSeconds:Math.round(next.travel!),estimatedArrivalAt:new Date(arrival).toISOString()});current=next.node;}
 return {ordered:order.map(i=>chronological[i]),route:{source:"road_route_optimized",distanceMeters:Math.round(totalDistance),durationSeconds:Math.round(totalDuration),warning:null,legs}};
}

async function loadPickupPlan(tx:any,userId:string,parentOrderId:string,secret:string){
 const runs=await sequelize.query<any>("SELECT id,parent_order_id AS \"parentOrderId\",status,idempotency_key AS \"idempotencyKey\",request_fingerprint AS fingerprint,pickup_count AS \"pickupCount\",route_source AS \"routeSource\",route_distance_meters AS \"routeDistanceMeters\",route_duration_seconds AS \"routeDurationSeconds\",route_warning AS \"routeWarning\",route_plan AS \"routePlan\",created_at AS \"createdAt\" FROM marketplace.parent_order_pickup_runs WHERE user_id=:userId AND parent_order_id=:parentOrderId ORDER BY created_at DESC LIMIT 1",
  {replacements:{userId,parentOrderId},type:QueryTypes.SELECT,transaction:tx});
 if(!runs.length)return null;const run=runs[0];
 const legs=await sequelize.query<any>("SELECT id,tenant_id AS \"tenantId\",store_id AS \"storeId\",child_order_id AS \"childOrderId\",sequence_number AS \"sequenceNumber\",store_name AS \"storeName\",pickup_address AS \"pickupAddress\",pickup_slot_window_id AS \"pickupSlotWindowId\",slot_starts_at AS \"slotStartsAt\",slot_ends_at AS \"slotEndsAt\",status,cod_amount_minor AS \"codAmountMinor\",currency_code AS \"currencyCode\",cod_status AS \"codStatus\",cod_collected_minor AS \"codCollectedMinor\",cod_reference AS \"codReference\",ready_at AS \"readyAt\",collected_at AS \"collectedAt\" FROM marketplace.parent_order_pickup_legs WHERE run_id=:runId AND user_id=:userId ORDER BY sequence_number",
  {replacements:{runId:run.id,userId},type:QueryTypes.SELECT,transaction:tx});
 return {...run,legs:legs.map((leg:any)=>({...leg,pickupCode:pickupCode(secret,userId,run.id,leg.id)}))};
}

async function syncMarketplacePickupPlanToStoreTenants(userId:string,plan:any){
 const created:any[]=[];
 try{
  for(const leg of plan.legs??[]){
   const codeHash=createHash("sha256").update(leg.pickupCode).digest("hex");
   const result=await withTenantTransaction(leg.tenantId,async tx=>{
    const existing=await sequelize.query<any>("SELECT pickup_code_hash,child_order_id,pickup_slot_window_id FROM commerce.marketplace_pickup_legs WHERE tenant_id=:tenantId AND parent_run_id=:runId AND parent_leg_id=:legId FOR UPDATE",{replacements:{tenantId:leg.tenantId,runId:plan.id,legId:leg.id},type:QueryTypes.SELECT,transaction:tx});
    if(existing.length){
     if(existing[0].status==="cancelled")throw fail("MARKETPLACE_PICKUP_TENANT_MIRROR_CANCELLED",409);
     if(existing[0].pickup_code_hash!==codeHash||existing[0].child_order_id!==leg.childOrderId||existing[0].pickup_slot_window_id!==leg.pickupSlotWindowId)throw fail("MARKETPLACE_PICKUP_TENANT_MIRROR_CONFLICT",409);
     return {created:false};
    }
    const windows=await sequelize.query<any>("SELECT id,reserved_count,capacity FROM store.pickup_slot_windows WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:windowId AND starts_at=:slotStart AND ends_at=:slotEnd AND status='active' FOR UPDATE",{replacements:{tenantId:leg.tenantId,storeId:leg.storeId,windowId:leg.pickupSlotWindowId,slotStart:leg.slotStartsAt,slotEnd:leg.slotEndsAt},type:QueryTypes.SELECT,transaction:tx});
    if(!windows.length||Number(windows[0].reserved_count)>=Number(windows[0].capacity))throw fail("MARKETPLACE_PICKUP_SLOT_CAPACITY_EXCEEDED",409);
    await sequelize.query("UPDATE store.pickup_slot_windows SET reserved_count=reserved_count+1,updated_at=now() WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:windowId AND reserved_count<capacity",{replacements:{tenantId:leg.tenantId,storeId:leg.storeId,windowId:leg.pickupSlotWindowId},transaction:tx});
    await sequelize.query("INSERT INTO commerce.marketplace_pickup_legs(tenant_id,store_id,parent_user_id,parent_run_id,parent_leg_id,parent_order_id,child_order_id,pickup_slot_window_id,pickup_code_hash,slot_starts_at,slot_ends_at,status,cod_amount_minor,currency_code,cod_status) VALUES(:tenantId,:storeId,:userId,:runId,:legId,:parentOrderId,:childOrderId,:windowId,:codeHash,:slotStart,:slotEnd,'scheduled',:codAmount,:currency,:codStatus)",{replacements:{tenantId:leg.tenantId,storeId:leg.storeId,userId,runId:plan.id,legId:leg.id,parentOrderId:plan.parentOrderId,childOrderId:leg.childOrderId,windowId:leg.pickupSlotWindowId,codeHash,slotStart:leg.slotStartsAt,slotEnd:leg.slotEndsAt,codAmount:leg.codAmountMinor,currency:leg.currencyCode,codStatus:leg.codStatus},transaction:tx});
    return {created:true};
   });
   if(result.created)created.push(leg);
  }
 }catch(error){
  for(const leg of created.reverse())await withTenantTransaction(leg.tenantId,async tx=>{
   const deleted=await sequelize.query<any>("DELETE FROM commerce.marketplace_pickup_legs WHERE tenant_id=:tenantId AND parent_run_id=:runId AND parent_leg_id=:legId AND status='scheduled' RETURNING pickup_slot_window_id",{replacements:{tenantId:leg.tenantId,runId:plan.id,legId:leg.id},type:QueryTypes.SELECT,transaction:tx});
   if(deleted.length)await sequelize.query("UPDATE store.pickup_slot_windows SET reserved_count=GREATEST(reserved_count-1,0),updated_at=now() WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:windowId",{replacements:{tenantId:leg.tenantId,storeId:leg.storeId,windowId:deleted[0].pickup_slot_window_id},transaction:tx});
  });
  throw error;
 }
}
export async function getMarketplacePickupConsolidation(userId:string,parentOrderId:string){const secret=pickupSecret();return withUserTransaction(userId,tx=>loadPickupPlan(tx,userId,parentOrderId,secret));}
export async function createMarketplacePickupConsolidation(userId:string,parentOrderId:string,idempotencyKey:string,slots:Slot[],startLocation?:{latitude:number;longitude:number}){
 const secret=pickupSecret(),sorted=[...slots].sort((a,b)=>new Date(a.slotStartsAt).getTime()-new Date(b.slotStartsAt).getTime());
 if(new Set(slots.map(x=>x.childOrderId)).size!==slots.length)throw fail("MARKETPLACE_PICKUP_CHILD_ORDER_DUPLICATE",400);
 const windows=sorted.map(slot=>({slot,...slotMillis(slot)}));
 for(let i=1;i<windows.length;i++)if(windows[i].start-windows[i-1].end<30*60000)throw fail("MARKETPLACE_PICKUP_SLOTS_REQUIRE_30_MINUTE_TRAVEL_BUFFER",400);
 const fingerprint=createHash("sha256").update(JSON.stringify({parentOrderId,idempotencyKey,slots:sorted,startLocation:startLocation??null})).digest("hex");
 const initial=await withUserTransaction(userId,async tx=>{
  const parent=await sequelize.query<any>("SELECT id,status,fulfilment_method AS \"fulfilmentMethod\" FROM marketplace.parent_orders WHERE id=:parentOrderId AND user_id=:userId FOR UPDATE",
   {replacements:{parentOrderId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!parent.length)throw fail("MARKETPLACE_ORDER_NOT_FOUND",404);
  if(parent[0].status!=="placed"||parent[0].fulfilmentMethod!=="pickup")throw fail("MARKETPLACE_ORDER_NOT_READY_FOR_PICKUP_CONSOLIDATION");
  const existing=await loadPickupPlan(tx,userId,parentOrderId,secret);
  if(existing&&existing.status!=="cancelled"){if(existing.fingerprint!==fingerprint)throw fail("MARKETPLACE_PICKUP_CONSOLIDATION_ALREADY_CREATED",409);return {existing};}
  const children=await sequelize.query<Child>("SELECT tenant_id,store_id,order_id,store_name,sequence_number FROM marketplace.parent_order_children WHERE parent_order_id=:parentOrderId AND user_id=:userId ORDER BY sequence_number",
   {replacements:{parentOrderId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(children.length<2||children.length!==slots.length)throw fail("MARKETPLACE_PICKUP_REQUIRES_A_SLOT_FOR_EVERY_CHILD_STORE",400);
  const childIds=new Set(children.map(x=>x.order_id));if(slots.some(x=>!childIds.has(x.childOrderId)))throw fail("MARKETPLACE_PICKUP_SLOT_CHILD_ORDER_MISMATCH",400);
  return {children};
 });
 if(initial.existing){await syncMarketplacePickupPlanToStoreTenants(userId,initial.existing);return {...initial.existing,replayed:true};}
 const details:any[]=[];
 for(const child of initial.children){
  const slot=windows.find(x=>x.slot.childOrderId===child.order_id);if(!slot)throw fail("MARKETPLACE_PICKUP_SLOT_MISSING",400);
  const rows=await withTenantTransaction(child.tenant_id,tx=>sequelize.query<any>("SELECT o.status,o.payment_method AS \"paymentMethod\",o.total_minor::text AS \"totalMinor\",o.currency_code AS \"currencyCode\",jsonb_build_object('line1',a.line1,'line2',a.line2,'locality',a.locality,'city',a.city,'district',a.district,'stateCode',a.state_code,'postalCode',a.postal_code,'countryCode',a.country_code,'latitude',a.latitude,'longitude',a.longitude) AS \"pickupAddress\" FROM commerce.orders o JOIN store.stores s ON s.id=o.store_id AND s.tenant_id=o.tenant_id LEFT JOIN LATERAL(SELECT * FROM store.store_addresses WHERE tenant_id=s.tenant_id AND store_id=s.id ORDER BY CASE address_type WHEN 'pickup' THEN 0 WHEN 'registered' THEN 1 WHEN 'shipping' THEN 2 ELSE 3 END,created_at LIMIT 1)a ON true WHERE o.tenant_id=:tenantId AND o.store_id=:storeId AND o.id=:orderId LIMIT 1",
   {replacements:{tenantId:child.tenant_id,storeId:child.store_id,orderId:child.order_id},type:QueryTypes.SELECT,transaction:tx}));
  if(!rows.length||["cancelled","payment_failed","refunded"].includes(String(rows[0].status)))throw fail("MARKETPLACE_PICKUP_CHILD_ORDER_NOT_ELIGIBLE",409);
  if(!rows[0].pickupAddress?.line1||!rows[0].pickupAddress?.city)throw fail("MARKETPLACE_STORE_PICKUP_ADDRESS_REQUIRED",409);
  const pickupSlotWindowId=await assertPickupSlotWindowAvailable(child.tenant_id,child.store_id,slot.slot.slotStartsAt,slot.slot.slotEndsAt);
  const cod=["cod","cash_on_delivery"].includes(String(rows[0].paymentMethod).toLowerCase());
  details.push({...child,...rows[0],sequence_number:windows.findIndex(x=>x.slot.childOrderId===child.order_id)+1,slot,pickupSlotWindowId,codAmountMinor:cod?String(rows[0].totalMinor):"0",codStatus:cod?"pending":"not_required"});
 }
 const optimized=await optimizePickupStops(details,startLocation);details.splice(0,details.length,...optimized.ordered);details.forEach((item,index)=>item.sequence_number=index+1);
 const created=await withUserTransaction(userId,async tx=>{
  const prior=await loadPickupPlan(tx,userId,parentOrderId,secret);
  if(prior&&prior.status!=="cancelled"){if(prior.fingerprint!==fingerprint)throw fail("MARKETPLACE_PICKUP_CONSOLIDATION_ALREADY_CREATED",409);return {plan:prior,replayed:true};}
  const runRows=await sequelize.query<any>("INSERT INTO marketplace.parent_order_pickup_runs(parent_order_id,user_id,status,idempotency_key,request_fingerprint,pickup_count,route_source,route_distance_meters,route_duration_seconds,route_warning,route_plan) VALUES(:parentOrderId,:userId,'scheduled',:key,:fingerprint,:count,:routeSource,:routeDistance,:routeDuration,:routeWarning,CAST(:routePlan AS jsonb)) RETURNING id,status",
   {replacements:{parentOrderId,userId,key:idempotencyKey,fingerprint,count:details.length,routeSource:optimized.route.source,routeDistance:optimized.route.distanceMeters,routeDuration:optimized.route.durationSeconds,routeWarning:optimized.route.warning,routePlan:JSON.stringify(optimized.route)},type:QueryTypes.SELECT,transaction:tx});
  const run=runRows[0];
  for(const item of details){
   const legId=randomUUID(),code=pickupCode(secret,userId,run.id,legId);
   await sequelize.query("INSERT INTO marketplace.parent_order_pickup_legs(id,run_id,parent_order_id,user_id,tenant_id,store_id,child_order_id,sequence_number,store_name,pickup_address,pickup_slot_window_id,slot_starts_at,slot_ends_at,status,pickup_code_hash,cod_amount_minor,currency_code,cod_status) VALUES(:id,:runId,:parentOrderId,:userId,:tenantId,:storeId,:childOrderId,:sequence,:storeName,CAST(:address AS jsonb),:windowId,:slotStart,:slotEnd,'scheduled',:codeHash,:codAmount,:currency,:codStatus)",
    {replacements:{id:legId,runId:run.id,parentOrderId,userId,tenantId:item.tenant_id,storeId:item.store_id,childOrderId:item.order_id,sequence:item.sequence_number,storeName:item.store_name,address:JSON.stringify(item.pickupAddress),windowId:item.pickupSlotWindowId,slotStart:item.slot.slotStartsAt,slotEnd:item.slot.slotEndsAt,codeHash:createHash("sha256").update(code).digest("hex"),codAmount:item.codAmountMinor,currency:item.currencyCode,codStatus:item.codStatus},transaction:tx});
  }
  await sequelize.query("INSERT INTO marketplace.parent_order_pickup_run_events(run_id,parent_order_id,user_id,event_type,metadata) VALUES(:runId,:parentOrderId,:userId,'pickup_plan_created',CAST(:metadata AS jsonb))",
   {replacements:{runId:run.id,parentOrderId,userId,metadata:JSON.stringify({pickupCount:details.length,travelBufferMinutes:30,routeSource:optimized.route.source,distanceMeters:optimized.route.distanceMeters,durationSeconds:optimized.route.durationSeconds,warning:optimized.route.warning,sequence:optimized.route.legs})},transaction:tx});
  return {plan:await loadPickupPlan(tx,userId,parentOrderId,secret),replayed:false};
 });
 await syncMarketplacePickupPlanToStoreTenants(userId,created.plan);return {...created.plan,replayed:created.replayed};
}

export async function cancelMarketplacePickupConsolidation(userId:string,parentOrderId:string){
 const secret=pickupSecret(),plan=await withUserTransaction(userId,tx=>loadPickupPlan(tx,userId,parentOrderId,secret));
 if(!plan)throw fail("MARKETPLACE_PICKUP_CONSOLIDATION_NOT_FOUND",404);
 if(plan.status==="cancelled")return {parentOrderId,status:"cancelled",replayed:true};
 if(plan.legs.some((leg:any)=>leg.status!=="scheduled"))throw fail("MARKETPLACE_PICKUP_CANNOT_CANCEL_AFTER_STORE_PREPARATION",409);
 const cancelled:any[]=[];
 try{
  for(const leg of plan.legs){
   const didCancel=await withTenantTransaction(leg.tenantId,async tx=>{
    const rows=await sequelize.query<any>("SELECT status,pickup_slot_window_id FROM commerce.marketplace_pickup_legs WHERE tenant_id=:tenantId AND parent_run_id=:runId AND parent_leg_id=:legId FOR UPDATE",{replacements:{tenantId:leg.tenantId,runId:plan.id,legId:leg.id},type:QueryTypes.SELECT,transaction:tx});
    if(!rows.length||rows[0].status==="cancelled")return false;
    if(rows[0].status!=="scheduled")throw fail("MARKETPLACE_PICKUP_CANNOT_CANCEL_AFTER_STORE_PREPARATION",409);
    await sequelize.query("UPDATE commerce.marketplace_pickup_legs SET status='cancelled',cancelled_at=now(),updated_at=now() WHERE tenant_id=:tenantId AND parent_run_id=:runId AND parent_leg_id=:legId",{replacements:{tenantId:leg.tenantId,runId:plan.id,legId:leg.id},transaction:tx});
    await sequelize.query("UPDATE store.pickup_slot_windows SET reserved_count=GREATEST(reserved_count-1,0),updated_at=now() WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:windowId",{replacements:{tenantId:leg.tenantId,storeId:leg.storeId,windowId:rows[0].pickup_slot_window_id},transaction:tx});
    await sequelize.query("INSERT INTO commerce.marketplace_pickup_leg_events(tenant_id,pickup_leg_id,event_type,metadata) SELECT :tenantId,id,'cancelled','{}'::jsonb FROM commerce.marketplace_pickup_legs WHERE tenant_id=:tenantId AND parent_run_id=:runId AND parent_leg_id=:legId",{replacements:{tenantId:leg.tenantId,runId:plan.id,legId:leg.id},transaction:tx});
    return true;
   });
   if(didCancel)cancelled.push(leg);
  }
 }catch(error){
  for(const leg of cancelled.reverse())await withTenantTransaction(leg.tenantId,async tx=>{
   const rows=await sequelize.query<any>("UPDATE commerce.marketplace_pickup_legs SET status='scheduled',cancelled_at=NULL,updated_at=now() WHERE tenant_id=:tenantId AND parent_run_id=:runId AND parent_leg_id=:legId AND status='cancelled' RETURNING pickup_slot_window_id",{replacements:{tenantId:leg.tenantId,runId:plan.id,legId:leg.id},type:QueryTypes.SELECT,transaction:tx});
   if(rows.length){
    await sequelize.query("UPDATE store.pickup_slot_windows SET reserved_count=reserved_count+1,updated_at=now() WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:windowId AND reserved_count<capacity",{replacements:{tenantId:leg.tenantId,storeId:leg.storeId,windowId:rows[0].pickup_slot_window_id},transaction:tx});
    await sequelize.query("INSERT INTO commerce.marketplace_pickup_leg_events(tenant_id,pickup_leg_id,event_type,metadata) SELECT :tenantId,id,'cancellation_reverted','{}'::jsonb FROM commerce.marketplace_pickup_legs WHERE tenant_id=:tenantId AND parent_run_id=:runId AND parent_leg_id=:legId",{replacements:{tenantId:leg.tenantId,runId:plan.id,legId:leg.id},transaction:tx});
   }
  });
  throw error;
 }
 return withUserTransaction(userId,async tx=>{
  await sequelize.query("UPDATE marketplace.parent_order_pickup_legs SET status='cancelled',cancelled_at=now(),updated_at=now() WHERE run_id=:runId AND user_id=:userId AND status='scheduled'",{replacements:{runId:plan.id,userId},transaction:tx});
  await sequelize.query("UPDATE marketplace.parent_order_pickup_runs SET status='cancelled',cancelled_at=now(),updated_at=now() WHERE id=:runId AND user_id=:userId",{replacements:{runId:plan.id,userId},transaction:tx});
  await sequelize.query("INSERT INTO marketplace.parent_order_pickup_run_events(run_id,parent_order_id,user_id,event_type,metadata) VALUES(:runId,:parentOrderId,:userId,'pickup_plan_cancelled',CAST(:metadata AS jsonb))",{replacements:{runId:plan.id,parentOrderId,userId,metadata:JSON.stringify({reason:"customer_cancelled"})},transaction:tx});
  return {parentOrderId,status:"cancelled",replayed:false};
 });
}
