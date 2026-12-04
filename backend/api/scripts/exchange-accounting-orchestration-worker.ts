import {randomUUID} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../src/db/index.js";
import {withTenantTransaction} from "../src/tenancy/context.js";
import {processExchangeAccountingBacklog} from "../src/finance/service.js";

const actorId=String(process.env.EXCHANGE_ACCOUNTING_WORKER_USER_ID??"").trim();
if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(actorId))
 throw new Error("EXCHANGE_ACCOUNTING_WORKER_USER_ID must be a configured tenant service-user UUID");
const workerId="exchange-accounting-"+process.pid+"-"+randomUUID().slice(0,8);
const bounded=(value:string|undefined,fallback:number,min:number,max:number)=>{const n=Number(value??fallback);return Number.isFinite(n)?Math.min(Math.max(Math.trunc(n),min),max):fallback;};
const pollMs=bounded(process.env.EXCHANGE_ACCOUNTING_POLL_MS,30000,5000,300000);
const batchSize=bounded(process.env.EXCHANGE_ACCOUNTING_BATCH_SIZE,10,1,25);
const once=process.argv.includes("--once");
let stopping=false;
process.once("SIGINT",()=>{stopping=true;});
process.once("SIGTERM",()=>{stopping=true;});
const sleep=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));

async function runOnce(){
 const tenants=await sequelize.query<any>(`SELECT t.id FROM tenant.tenants t
  JOIN tenant.tenant_memberships m ON m.tenant_id=t.id AND m.user_id=:actorId AND m.status='active'
  WHERE t.status='active' ORDER BY t.id`,{replacements:{actorId},type:QueryTypes.SELECT});
 let candidates=0,completed=0,failed=0;
 for(const tenant of tenants){
  const result=await processExchangeAccountingBacklog(tenant.id,actorId,batchSize);
  candidates+=result.candidateCount;completed+=result.completedCount;failed+=result.failedCount;
  if(result.candidateCount)process.stdout.write(JSON.stringify({workerId,tenantId:tenant.id,...result})+"\n");
 }
 return {tenantCount:tenants.length,candidates,completed,failed};
}
try{
 do{
  try{const result=await runOnce();if(result.candidates||result.failed)process.stdout.write(JSON.stringify({workerId,...result})+"\n");}
  catch(error){process.stderr.write(JSON.stringify({workerId,error:error instanceof Error?error.message:String(error)})+"\n");}
  if(once||stopping)break;
  await sleep(pollMs);
 }while(!stopping);
}finally{await sequelize.close();}
