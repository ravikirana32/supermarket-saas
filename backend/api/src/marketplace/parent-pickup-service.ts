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
async function loadPickupPlan(tx:any,userId:string,parentOrderId:string,secret:string){
 const runs=await sequelize.query<any>("SELECT id,parent_order_id AS \"parentOrderId\",status,idempotency_key AS \"idempotencyKey\",request_fingerprint AS fingerprint,pickup_count AS \"pickupCount\",created_at AS \"createdAt\" FROM marketplace.parent_order_pickup_runs WHERE user_id=:userId AND parent_order_id=:parentOrderId",
  {replacements:{userId,parentOrderId},type:QueryTypes.SELECT,transaction:tx});
 if(!runs.length)return null;const run=runs[0];
 const legs=await sequelize.query<any>("SELECT id,tenant_id AS \"tenantId\",store_id AS \"storeId\",child_order_id AS \"childOrderId\",sequence_number AS \"sequenceNumber\",store_name AS \"storeName\",pickup_address AS \"pickupAddress\",slot_starts_at AS \"slotStartsAt\",slot_ends_at AS \"slotEndsAt\",status,cod_amount_minor AS \"codAmountMinor\",currency_code AS \"currencyCode\",cod_status AS \"codStatus\",cod_collected_minor AS \"codCollectedMinor\",cod_reference AS \"codReference\",ready_at AS \"readyAt\",collected_at AS \"collectedAt\" FROM marketplace.parent_order_pickup_legs WHERE run_id=:runId AND user_id=:userId ORDER BY sequence_number",
  {replacements:{runId:run.id,userId},type:QueryTypes.SELECT,transaction:tx});
 return {...run,legs:legs.map((leg:any)=>({...leg,pickupCode:pickupCode(secret,userId,run.id,leg.id)}))};
}

async function syncMarketplacePickupPlanToStoreTenants(userId:string,plan:any){
 for(const leg of plan.legs??[]){
  const codeHash=createHash("sha256").update(leg.pickupCode).digest("hex");
  await withTenantTransaction(leg.tenantId,async tx=>{
   await sequelize.query("INSERT INTO commerce.marketplace_pickup_legs(tenant_id,store_id,parent_user_id,parent_run_id,parent_leg_id,parent_order_id,child_order_id,pickup_code_hash,slot_starts_at,slot_ends_at,status,cod_amount_minor,currency_code,cod_status) VALUES(:tenantId,:storeId,:userId,:runId,:legId,:parentOrderId,:childOrderId,:codeHash,:slotStart,:slotEnd,'scheduled',:codAmount,:currency,:codStatus) ON CONFLICT(tenant_id,parent_run_id,parent_leg_id) DO NOTHING",
    {replacements:{tenantId:leg.tenantId,storeId:leg.storeId,userId,runId:plan.id,legId:leg.id,parentOrderId:plan.parentOrderId,childOrderId:leg.childOrderId,codeHash,slotStart:leg.slotStartsAt,slotEnd:leg.slotEndsAt,codAmount:leg.codAmountMinor,currency:leg.currencyCode,codStatus:leg.codStatus},transaction:tx});
   const rows=await sequelize.query<any>("SELECT pickup_code_hash AS hash,child_order_id AS \"childOrderId\" FROM commerce.marketplace_pickup_legs WHERE tenant_id=:tenantId AND parent_run_id=:runId AND parent_leg_id=:legId FOR UPDATE",
    {replacements:{tenantId:leg.tenantId,runId:plan.id,legId:leg.id},type:QueryTypes.SELECT,transaction:tx});
   if(!rows.length||rows[0].hash!==codeHash||rows[0].childOrderId!==leg.childOrderId)throw fail("MARKETPLACE_PICKUP_TENANT_MIRROR_CONFLICT",409);
  });
 }
}
export async function getMarketplacePickupConsolidation(userId:string,parentOrderId:string){const secret=pickupSecret();return withUserTransaction(userId,tx=>loadPickupPlan(tx,userId,parentOrderId,secret));}
export async function createMarketplacePickupConsolidation(userId:string,parentOrderId:string,idempotencyKey:string,slots:Slot[]){
 const secret=pickupSecret(),sorted=[...slots].sort((a,b)=>new Date(a.slotStartsAt).getTime()-new Date(b.slotStartsAt).getTime());
 if(new Set(slots.map(x=>x.childOrderId)).size!==slots.length)throw fail("MARKETPLACE_PICKUP_CHILD_ORDER_DUPLICATE",400);
 const windows=sorted.map(slot=>({slot,...slotMillis(slot)}));
 for(let i=1;i<windows.length;i++)if(windows[i].start-windows[i-1].end<30*60000)throw fail("MARKETPLACE_PICKUP_SLOTS_REQUIRE_30_MINUTE_TRAVEL_BUFFER",400);
 const fingerprint=createHash("sha256").update(JSON.stringify({parentOrderId,idempotencyKey,slots:sorted})).digest("hex");
 const initial=await withUserTransaction(userId,async tx=>{
  const parent=await sequelize.query<any>("SELECT id,status,fulfilment_method AS \"fulfilmentMethod\" FROM marketplace.parent_orders WHERE id=:parentOrderId AND user_id=:userId FOR UPDATE",
   {replacements:{parentOrderId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!parent.length)throw fail("MARKETPLACE_ORDER_NOT_FOUND",404);
  if(parent[0].status!=="placed"||parent[0].fulfilmentMethod!=="pickup")throw fail("MARKETPLACE_ORDER_NOT_READY_FOR_PICKUP_CONSOLIDATION");
  const existing=await loadPickupPlan(tx,userId,parentOrderId,secret);
  if(existing){if(existing.fingerprint!==fingerprint)throw fail("MARKETPLACE_PICKUP_CONSOLIDATION_ALREADY_CREATED",409);return {existing};}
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
  await assertPickupSlotWindowAvailable(child.tenant_id,child.store_id,slot.slot.slotStartsAt,slot.slot.slotEndsAt);
  const cod=["cod","cash_on_delivery"].includes(String(rows[0].paymentMethod).toLowerCase());
  details.push({...child,...rows[0],slot,codAmountMinor:cod?String(rows[0].totalMinor):"0",codStatus:cod?"pending":"not_required"});
 }
 const created=await withUserTransaction(userId,async tx=>{
  const prior=await loadPickupPlan(tx,userId,parentOrderId,secret);
  if(prior){if(prior.fingerprint!==fingerprint)throw fail("MARKETPLACE_PICKUP_CONSOLIDATION_ALREADY_CREATED",409);return {plan:prior,replayed:true};}
  const runRows=await sequelize.query<any>("INSERT INTO marketplace.parent_order_pickup_runs(parent_order_id,user_id,status,idempotency_key,request_fingerprint,pickup_count) VALUES(:parentOrderId,:userId,'scheduled',:key,:fingerprint,:count) RETURNING id,status",
   {replacements:{parentOrderId,userId,key:idempotencyKey,fingerprint,count:details.length},type:QueryTypes.SELECT,transaction:tx});
  const run=runRows[0];
  for(const item of details){
   const legId=randomUUID(),code=pickupCode(secret,userId,run.id,legId);
   await sequelize.query("INSERT INTO marketplace.parent_order_pickup_legs(id,run_id,parent_order_id,user_id,tenant_id,store_id,child_order_id,sequence_number,store_name,pickup_address,slot_starts_at,slot_ends_at,status,pickup_code_hash,cod_amount_minor,currency_code,cod_status) VALUES(:id,:runId,:parentOrderId,:userId,:tenantId,:storeId,:childOrderId,:sequence,:storeName,CAST(:address AS jsonb),:slotStart,:slotEnd,'scheduled',:codeHash,:codAmount,:currency,:codStatus)",
    {replacements:{id:legId,runId:run.id,parentOrderId,userId,tenantId:item.tenant_id,storeId:item.store_id,childOrderId:item.order_id,sequence:item.sequence_number,storeName:item.store_name,address:JSON.stringify(item.pickupAddress),slotStart:item.slot.slotStartsAt,slotEnd:item.slot.slotEndsAt,codeHash:createHash("sha256").update(code).digest("hex"),codAmount:item.codAmountMinor,currency:item.currencyCode,codStatus:item.codStatus},transaction:tx});
  }
  await sequelize.query("INSERT INTO marketplace.parent_order_pickup_run_events(run_id,parent_order_id,user_id,event_type,metadata) VALUES(:runId,:parentOrderId,:userId,'pickup_plan_created',CAST(:metadata AS jsonb))",
   {replacements:{runId:run.id,parentOrderId,userId,metadata:JSON.stringify({pickupCount:details.length,travelBufferMinutes:30})},transaction:tx});
  return {plan:await loadPickupPlan(tx,userId,parentOrderId,secret),replayed:false};
 });
 await syncMarketplacePickupPlanToStoreTenants(userId,created.plan);return {...created.plan,replayed:created.replayed};
}
