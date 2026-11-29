import {expireLoyaltyPointsBatch} from "../src/loyalty/service.js";
import {sequelize} from "../src/db/index.js";

const pollMs=Math.min(Math.max(Number(process.env.LOYALTY_EXPIRY_POLL_MS??3600000),60000),86400000);
const batchSize=Math.min(Math.max(Number(process.env.LOYALTY_EXPIRY_BATCH_SIZE??100),1),500);
const once=process.argv.includes("--once");
let running=true;
process.on("SIGINT",()=>running=false);
process.on("SIGTERM",()=>running=false);

async function runOnce(){
 const result=await expireLoyaltyPointsBatch(batchSize);
 if(result.expired)process.stdout.write(`Loyalty points expiry: expired=${result.expired}\n`);
}
try{
 do{
  await runOnce();
  if(once)break;
  await new Promise(resolve=>setTimeout(resolve,pollMs));
 }while(running);
}finally{
 await sequelize.close();
}
