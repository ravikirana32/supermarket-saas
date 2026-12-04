import {randomUUID} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../src/db/index.js";
import {withTenantTransaction} from "../src/tenancy/context.js";
import {reconcileOrderExchangeSettlementPayment} from "../src/commerce/exchange-settlement-payment-service.js";

const actorId=String(process.env.EXCHANGE_PAYMENT_RECONCILIATION_WORKER_USER_ID??"").trim();
if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(actorId))
 throw new Error("EXCHANGE_PAYMENT_RECONCILIATION_WORKER_USER_ID must be a configured tenant service-user UUID");
const workerId="exchange-payment-reconcile-"+process.pid+"-"+randomUUID().slice(0,8);
const bounded=(value:string|undefined,fallback:number,min:number,max:number)=>{const n=Number(value??fallback);return Number.isFinite(n)?Math.min(Math.max(Math.trunc(n),min),max):fallback;};
const pollMs=bounded(process.env.EXCHANGE_PAYMENT_RECONCILIATION_POLL_MS,30000,10000,300000);
const batchSize=bounded(process.env.EXCHANGE_PAYMENT_RECONCILIATION_BATCH_SIZE,25,1,100);
const once=process.argv.includes("--once");
let stopping=false;
process.once("SIGINT",()=>{stopping=true;});process.once("SIGTERM",()=>{stopping=true;});
const sleep=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
async function runOnce(){
 const tenants=await sequelize.query<any>(`SELECT t.id FROM tenant.tenants t JOIN tenant.tenant_memberships m
  ON m.tenant_id=t.id AND m.user_id=:actorId AND m.status='active' WHERE t.status='active' ORDER BY t.id`,
  {replacements:{actorId},type:QueryTypes.SELECT});
 let checked=0,settled=0,pending=0,failed=0;
 for(const tenant of tenants){
  const rows=await withTenantTransaction(tenant.id,tx=>sequelize.query<any>(`SELECT q.id AS "quoteId",q.order_id AS "orderId",s.id AS "settlementId",a.id AS "attemptId"
   FROM commerce.order_exchange_settlements s JOIN commerce.order_exchange_quotes q ON q.id=s.quote_id AND q.tenant_id=s.tenant_id
   JOIN LATERAL(SELECT x.id,x.status,x.updated_at FROM commerce.order_exchange_settlement_payment_attempts x
    WHERE x.tenant_id=s.tenant_id AND x.settlement_id=s.id ORDER BY x.attempt_number DESC,x.id DESC LIMIT 1) a ON true
   WHERE s.tenant_id=:tenantId AND s.settlement_type='customer_due'
    AND s.status IN ('payment_pending','payment_due') AND a.status IN ('unknown','requesting','ready')
    AND a.updated_at<=now()-interval '60 seconds'
   ORDER BY a.updated_at,s.id LIMIT :batchSize`,
   {replacements:{tenantId:tenant.id,batchSize},type:QueryTypes.SELECT,transaction:tx}));
  for(const row of rows){checked++;try{const result=await reconcileOrderExchangeSettlementPayment(tenant.id,actorId,row.quoteId,row.orderId);
   if(result.done||result.settlementStatus==="settled"||result.status==="settled")settled++;else pending++;
   process.stdout.write(JSON.stringify({workerId,tenantId:tenant.id,quoteId:row.quoteId,result})+"\n");
  }catch(error){failed++;process.stderr.write(JSON.stringify({workerId,tenantId:tenant.id,quoteId:row.quoteId,error:error instanceof Error?error.message:String(error)})+"\n");}}
 }
 return {tenantCount:tenants.length,checked,settled,pending,failed};
}
try{do{try{const result=await runOnce();if(result.checked||result.failed)process.stdout.write(JSON.stringify({workerId,...result})+"\n");}
 catch(error){process.stderr.write(JSON.stringify({workerId,error:error instanceof Error?error.message:String(error)})+"\n");}
 if(once||stopping)break;await sleep(pollMs);}while(!stopping);}finally{await sequelize.close();}
