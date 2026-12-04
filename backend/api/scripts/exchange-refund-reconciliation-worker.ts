import {randomUUID} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../src/db/index.js";
import {withTenantTransaction} from "../src/tenancy/context.js";
import {dispatchOrderExchangeSettlementRefund} from "../src/commerce/exchange-settlement-payment-service.js";

const actorId=String(process.env.EXCHANGE_REFUND_WORKER_USER_ID??"").trim();
if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(actorId))
 throw new Error("EXCHANGE_REFUND_WORKER_USER_ID must be a configured tenant service-user UUID");
if(process.env.RAZORPAY_REFUNDS_ENABLED!=="true")throw new Error("RAZORPAY_REFUNDS_ENABLED must be true before enabling exchange refund worker");
const workerId="exchange-refund-"+process.pid+"-"+randomUUID().slice(0,8);
const bounded=(value:string|undefined,fallback:number,min:number,max:number)=>{const n=Number(value??fallback);return Number.isFinite(n)?Math.min(Math.max(Math.trunc(n),min),max):fallback;};
const pollMs=bounded(process.env.EXCHANGE_REFUND_POLL_MS,60000,30000,600000);
const batchSize=bounded(process.env.EXCHANGE_REFUND_BATCH_SIZE,10,1,50);
const once=process.argv.includes("--once");
let stopping=false;
process.once("SIGINT",()=>{stopping=true;});process.once("SIGTERM",()=>{stopping=true;});
const sleep=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
async function runOnce(){
 const tenants=await sequelize.query<any>(`SELECT t.id FROM tenant.tenants t JOIN tenant.tenant_memberships m
  ON m.tenant_id=t.id AND m.user_id=:actorId AND m.status='active' WHERE t.status='active' ORDER BY t.id`,
  {replacements:{actorId},type:QueryTypes.SELECT});
 let checked=0,processed=0,failed=0;
 for(const tenant of tenants){
  const rows=await withTenantTransaction(tenant.id,tx=>sequelize.query<any>(`SELECT q.id AS "quoteId",q.store_id AS "storeId",s.status AS "settlementStatus"
   FROM commerce.order_exchange_settlements s JOIN commerce.order_exchange_quotes q ON q.id=s.quote_id AND q.tenant_id=s.tenant_id
   LEFT JOIN commerce.order_exchange_settlement_refunds r ON r.tenant_id=s.tenant_id AND r.settlement_id=s.id
   WHERE s.tenant_id=:tenantId AND s.settlement_type='customer_refund'
    AND s.status IN ('refund_due','refund_pending')
    AND (r.id IS NULL OR r.status IN ('pending_dispatch','submitted','outcome_unknown'))
    AND COALESCE(r.next_attempt_at,r.updated_at,s.updated_at)<=now()
    AND COALESCE(r.updated_at,s.updated_at)<=now()-interval '60 seconds'
    AND COALESCE(r.dispatch_attempts,0)<10
    AND NOT EXISTS(SELECT 1 FROM commerce.order_exchange_settlement_refund_dispatch_leases l
     WHERE l.tenant_id=s.tenant_id AND l.settlement_id=s.id AND l.lease_expires_at>now())
   ORDER BY s.updated_at,s.id LIMIT :batchSize`,
   {replacements:{tenantId:tenant.id,batchSize},type:QueryTypes.SELECT,transaction:tx}));
  for(const row of rows){checked++;try{const result=await dispatchOrderExchangeSettlementRefund(tenant.id,row.storeId,actorId,row.quoteId);
   processed++;process.stdout.write(JSON.stringify({workerId,tenantId:tenant.id,quoteId:row.quoteId,result})+"\n");
  }catch(error){failed++;process.stderr.write(JSON.stringify({workerId,tenantId:tenant.id,quoteId:row.quoteId,error:error instanceof Error?error.message:String(error)})+"\n");}}
 }
 return {tenantCount:tenants.length,checked,processed,failed};
}
try{do{try{const result=await runOnce();if(result.checked||result.failed)process.stdout.write(JSON.stringify({workerId,...result})+"\n");}
 catch(error){process.stderr.write(JSON.stringify({workerId,error:error instanceof Error?error.message:String(error)})+"\n");}
 if(once||stopping)break;await sleep(pollMs);}while(!stopping);}finally{await sequelize.close();}
