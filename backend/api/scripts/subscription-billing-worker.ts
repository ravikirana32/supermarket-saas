import { sequelize } from "../src/db/index.js";
import { runSubscriptionBillingAutomation } from "../src/platform/subscription-billing-service.js";

const pollMs=Math.min(Math.max(Number(process.env.SUBSCRIPTION_BILLING_POLL_MS??300000),15000),1800000);
const batchSize=Math.min(Math.max(Number(process.env.SUBSCRIPTION_BILLING_BATCH_SIZE??50),1),200);
const once=process.argv.includes("--once");
let running=true;
process.on("SIGINT",()=>{running=false;});
process.on("SIGTERM",()=>{running=false;});
async function runOnce(){
 const result=await runSubscriptionBillingAutomation(null,batchSize);
 process.stdout.write(`Subscription billing automation: ${JSON.stringify(result)}\n`);
}
try{
 do{
  try{await runOnce();}
  catch(error){process.stderr.write("subscription_billing_worker_failed code=SUBSCRIPTION_BILLING_AUTOMATION_FAILED\n");}
  if(once)break;
  await new Promise(resolve=>setTimeout(resolve,pollMs));
 }while(running);
}finally{await sequelize.close();}
