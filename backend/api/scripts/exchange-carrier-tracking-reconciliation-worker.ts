import {randomUUID} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../src/db/index.js";
import {withTenantTransaction} from "../src/tenancy/context.js";
import {refreshCarrierTracking} from "../src/delivery/carrier-adapter.js";

const bounded=(value:string|undefined,fallback:number,min:number,max:number)=>{const n=Number(value??fallback);return Number.isFinite(n)?Math.min(Math.max(Math.trunc(n),min),max):fallback;};
const pollMs=bounded(process.env.EXCHANGE_CARRIER_TRACKING_POLL_MS,60000,30000,600000);
const batchSize=bounded(process.env.EXCHANGE_CARRIER_TRACKING_BATCH_SIZE,25,1,100);
const once=process.argv.includes("--once");let stopping=false;
process.once("SIGINT",()=>{stopping=true;});process.once("SIGTERM",()=>{stopping=true;});
const sleep=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
async function runOnce(){
 const tenants=await sequelize.query<any>("SELECT id FROM tenant.tenants WHERE status='active' ORDER BY id",{type:QueryTypes.SELECT});
 let checked=0,updated=0,failed=0,disabled=0;
 for(const tenant of tenants){
  const leaseOwner=randomUUID();
  const rows=await withTenantTransaction(tenant.id,tx=>sequelize.query<any>(`WITH due AS (
   SELECT id FROM delivery.carrier_shipments WHERE tenant_id=:tenantId AND exchange_fulfilment_id IS NOT NULL
    AND status IN ('created','label_ready','tracking') AND tracking_poll_disabled_at IS NULL
    AND next_tracking_poll_at<=now() AND (tracking_poll_lease_until IS NULL OR tracking_poll_lease_until<=now())
   ORDER BY next_tracking_poll_at,id LIMIT :batchSize FOR UPDATE SKIP LOCKED
  ) UPDATE delivery.carrier_shipments s SET tracking_poll_lease_owner=:leaseOwner,
    tracking_poll_lease_until=now()+interval '2 minutes',tracking_poll_attempts=tracking_poll_attempts+1
   FROM due WHERE s.tenant_id=:tenantId AND s.id=due.id
   RETURNING s.id,s.store_id AS "storeId",s.carrier_code AS "carrierCode"`,
   {replacements:{tenantId:tenant.id,batchSize,leaseOwner},type:QueryTypes.SELECT,transaction:tx}));
  for(const row of rows){checked++;try{
   const result=await refreshCarrierTracking(tenant.id,row.storeId,row.id);
   await withTenantTransaction(tenant.id,tx=>sequelize.query(`UPDATE delivery.carrier_shipments SET last_tracking_poll_at=now(),
    next_tracking_poll_at=now()+interval '5 minutes',tracking_poll_failures=0,last_tracking_error=NULL,
    tracking_poll_lease_owner=NULL,tracking_poll_lease_until=NULL
    WHERE tenant_id=:tenantId AND id=:id AND tracking_poll_lease_owner=:leaseOwner`,
    {replacements:{tenantId:tenant.id,id:row.id,leaseOwner},transaction:tx}));
   updated+=result.eventCount;
  }catch(error){
   const code=error instanceof Error?error.message:"CARRIER_TRACKING_POLL_FAILED";
   const outcome=await withTenantTransaction(tenant.id,tx=>sequelize.query<any>(`UPDATE delivery.carrier_shipments SET last_tracking_poll_at=now(),
    tracking_poll_failures=tracking_poll_failures+1,last_tracking_error=:error,
    tracking_poll_disabled_at=CASE WHEN tracking_poll_failures+1>=12 THEN now() ELSE NULL END,
    next_tracking_poll_at=CASE WHEN tracking_poll_failures+1>=12 THEN NULL ELSE now()+(LEAST(21600,300*power(2,LEAST(tracking_poll_failures,6)))::int*interval '1 second') END,
    tracking_poll_lease_owner=NULL,tracking_poll_lease_until=NULL
    WHERE tenant_id=:tenantId AND id=:id AND tracking_poll_lease_owner=:leaseOwner
    RETURNING tracking_poll_disabled_at IS NOT NULL AS disabled`,
    {replacements:{tenantId:tenant.id,id:row.id,leaseOwner,error:code.slice(0,120)},type:QueryTypes.SELECT,transaction:tx}));
   if(outcome[0]?.disabled)disabled++;
   failed++;process.stderr.write(JSON.stringify({tenantId:tenant.id,shipmentId:row.id,error:code,disabled:Boolean(outcome[0]?.disabled),leaseOwned:Boolean(outcome.length)})+"\n");
  }}
 }
 return {tenantCount:tenants.length,checked,eventsApplied:updated,failed,disabled};
}
try{do{try{const result=await runOnce();if(result.checked||result.failed)process.stdout.write(JSON.stringify(result)+"\n");}
 catch(error){process.stderr.write(JSON.stringify({error:error instanceof Error?error.message:String(error)})+"\n");}
 if(once||stopping)break;await sleep(pollMs);}while(!stopping);}finally{await sequelize.close();}
