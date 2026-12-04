import {randomUUID} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../src/db/index.js";
import {withTenantTransaction} from "../src/tenancy/context.js";
import {createExchangeReplacementCarrierShipment} from "../src/delivery/carrier-adapter.js";

const actorId=String(process.env.EXCHANGE_CARRIER_BOOKING_WORKER_USER_ID??"").trim();
if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(actorId))
 throw new Error("EXCHANGE_CARRIER_BOOKING_WORKER_USER_ID must be a configured tenant service-user UUID");
const workerId="exchange-carrier-booking-"+process.pid+"-"+randomUUID().slice(0,8);
const bounded=(value:string|undefined,fallback:number,min:number,max:number)=>{const n=Number(value??fallback);return Number.isFinite(n)?Math.min(Math.max(Math.trunc(n),min),max):fallback;};
const pollMs=bounded(process.env.EXCHANGE_CARRIER_BOOKING_POLL_MS,30000,10000,300000);
const batchSize=bounded(process.env.EXCHANGE_CARRIER_BOOKING_BATCH_SIZE,10,1,50);
const once=process.argv.includes("--once");let stopping=false;
process.once("SIGINT",()=>{stopping=true;});process.once("SIGTERM",()=>{stopping=true;});
const sleep=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
async function runOnce(){
 const tenants=await sequelize.query<any>(`SELECT t.id FROM tenant.tenants t JOIN tenant.tenant_memberships m
  ON m.tenant_id=t.id AND m.user_id=:actorId AND m.status='active' WHERE t.status='active' ORDER BY t.id`,
  {replacements:{actorId},type:QueryTypes.SELECT});
 let checked=0,booked=0,failed=0,manualReview=0;
 for(const tenant of tenants){
  const leaseOwner=workerId+"-"+randomUUID();
  const rows=await withTenantTransaction(tenant.id,tx=>sequelize.query<any>(`WITH due AS (
   SELECT s.id,f.quote_id AS "quoteId",f.store_id AS "storeId",s.carrier_code AS "carrierCode"
   FROM delivery.carrier_shipments s JOIN commerce.order_exchange_replacement_fulfilments f
    ON f.id=s.exchange_fulfilment_id AND f.tenant_id=s.tenant_id
   WHERE s.tenant_id=:tenantId AND s.exchange_fulfilment_id IS NOT NULL
    AND s.status IN ('creating','outcome_unknown') AND s.next_attempt_at<=now()
    AND (s.recovery_lease_until IS NULL OR s.recovery_lease_until<=now())
   ORDER BY s.next_attempt_at,s.id LIMIT :batchSize FOR UPDATE OF s SKIP LOCKED
  ) UPDATE delivery.carrier_shipments s SET recovery_lease_owner=:leaseOwner,
    recovery_lease_until=now()+interval '2 minutes'
   FROM due WHERE s.tenant_id=:tenantId AND s.id=due.id
   RETURNING s.id AS "shipmentId",due."quoteId",due."storeId",due."carrierCode",s.attempts`,
   {replacements:{tenantId:tenant.id,batchSize,leaseOwner},type:QueryTypes.SELECT,transaction:tx}));
  for(const row of rows){checked++;try{
   const result=await createExchangeReplacementCarrierShipment(tenant.id,row.storeId,row.quoteId,row.carrierCode,actorId);
   await withTenantTransaction(tenant.id,tx=>sequelize.query("UPDATE delivery.carrier_shipments SET last_reconciled_at=now(),next_attempt_at=NULL,dead_lettered_at=NULL,recovery_lease_owner=NULL,recovery_lease_until=NULL WHERE tenant_id=:tenantId AND id=:id AND recovery_lease_owner=:leaseOwner",
    {replacements:{tenantId:tenant.id,id:row.shipmentId,leaseOwner},transaction:tx}));
   booked++;process.stdout.write(JSON.stringify({workerId,tenantId:tenant.id,quoteId:row.quoteId,result})+"\n");
  }catch(error){
   const code=error instanceof Error?error.message:"EXCHANGE_CARRIER_BOOKING_RECOVERY_FAILED";
   const state=await withTenantTransaction(tenant.id,tx=>sequelize.query<any>(`UPDATE delivery.carrier_shipments SET
    status=CASE WHEN status='failed' OR attempts>=8 THEN 'manual_review' ELSE 'outcome_unknown' END,
    last_reconciled_at=now(),last_error=:error,dead_lettered_at=CASE WHEN status='failed' OR attempts>=8 THEN now() ELSE NULL END,
    next_attempt_at=CASE WHEN status='failed' OR attempts>=8 THEN NULL ELSE now()+(LEAST(3600,30*power(2,LEAST(attempts,7)))::int*interval '1 second') END,
    recovery_lease_owner=NULL,recovery_lease_until=NULL
    WHERE tenant_id=:tenantId AND id=:id AND recovery_lease_owner=:leaseOwner RETURNING status`,
    {replacements:{tenantId:tenant.id,id:row.shipmentId,leaseOwner,error:code.slice(0,120)},type:QueryTypes.SELECT,transaction:tx}));
   if(state[0]?.status==="manual_review")manualReview++;
   failed++;process.stderr.write(JSON.stringify({workerId,tenantId:tenant.id,quoteId:row.quoteId,error:code,status:state[0]?.status})+"\n");
  }}
 }
 return {tenantCount:tenants.length,checked,booked,failed,manualReview};
}
try{do{try{const result=await runOnce();if(result.checked||result.failed)process.stdout.write(JSON.stringify({workerId,...result})+"\n");}
 catch(error){process.stderr.write(JSON.stringify({workerId,error:error instanceof Error?error.message:String(error)})+"\n");}
 if(once||stopping)break;await sleep(pollMs);}while(!stopping);}finally{await sequelize.close();}
