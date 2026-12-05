import {QueryTypes} from "sequelize";
import {sequelize} from "../src/db/index.js";
import {processCommerceChargebackPostingOutbox} from "../src/finance/chargeback-service.js";

const boundedInteger=(value:string|undefined,fallback:number,min:number,max:number)=>{
 const parsed=Number(value??fallback);
 return Number.isFinite(parsed)?Math.min(Math.max(Math.trunc(parsed),min),max):fallback;
};
const pollMs=boundedInteger(process.env.COMMERCE_CHARGEBACK_POSTING_POLL_MS,5000,1000,60000);
const batchSize=boundedInteger(process.env.COMMERCE_CHARGEBACK_POSTING_BATCH_SIZE,50,1,100);
const once=process.argv.includes("--once");
let running=true;
process.once("SIGINT",()=>{running=false;});
process.once("SIGTERM",()=>{running=false;});
const sleep=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));

async function runOnce(){
 const tenants=await sequelize.query<{id:string}>("SELECT id FROM tenant.tenants WHERE status='active' ORDER BY id",{type:QueryTypes.SELECT});
 let examined=0,posted=0,blocked=0,failed=0,skipped=0,tenantErrors=0;
 for(const tenant of tenants){
  try{
   const result=await processCommerceChargebackPostingOutbox(tenant.id,batchSize);
   examined+=result.examined;posted+=result.posted;blocked+=result.blocked;failed+=result.failed;skipped+=result.skipped;
  }catch(error){
   tenantErrors++;
   process.stderr.write(JSON.stringify({worker:"commerce-chargeback-posting",tenantId:tenant.id,error:String(error instanceof Error?error.message:error).slice(0,180)})+"\n");
  }
 }
 const summary={tenantCount:tenants.length,examined,posted,blocked,failed,skipped,tenantErrors};
 if(examined||tenantErrors)process.stdout.write(JSON.stringify({worker:"commerce-chargeback-posting",...summary})+"\n");
 return summary;
}

try{
 do{
  try{await runOnce();}
  catch(error){process.stderr.write(JSON.stringify({worker:"commerce-chargeback-posting",error:String(error instanceof Error?error.message:error).slice(0,180)})+"\n");}
  if(!once&&running)await sleep(pollMs);
 }while(!once&&running);
}finally{
 await sequelize.close();
}
