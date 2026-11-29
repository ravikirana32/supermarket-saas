import {randomUUID} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../src/db/index.js";
import {processFinancePostingOutboxBatch} from "../src/finance/service.js";

const workerId=`finance-posting-outbox-${process.pid}-${randomUUID().slice(0,8)}`;
const pollMs=Math.min(60000,Math.max(1000,Number(process.env.FINANCE_OUTBOX_POLL_MS??5000)));
const batchSize=Math.min(200,Math.max(1,Number(process.env.FINANCE_OUTBOX_BATCH_SIZE??50)));
let stopping=false;
process.once("SIGINT",()=>{stopping=true;});
process.once("SIGTERM",()=>{stopping=true;});
const sleep=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));

async function runOnce(){
 const tenants=await sequelize.query<any>(`SELECT id FROM tenant.tenants WHERE status='active' ORDER BY id`,
  {type:QueryTypes.SELECT});
 let total=0;
 for(const tenant of tenants){
  const result=await processFinancePostingOutboxBatch(tenant.id,batchSize,workerId);
  total+=result.processed;
 }
 return {tenantCount:tenants.length,processed:total};
}
try{
 while(!stopping){
  try{
   const result=await runOnce();
   if(result.processed>0)process.stdout.write(JSON.stringify({workerId,...result})+"\n");
  }catch(error:any){
   process.stderr.write(JSON.stringify({workerId,error:String(error?.message??error)})+"\n");
  }
  if(!stopping)await sleep(pollMs);
 }
}finally{
 await sequelize.close();
}
