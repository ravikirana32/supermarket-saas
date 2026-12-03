import { expirePendingCommercePayments } from "../src/commerce/service.js";
import { sequelize } from "../src/db/index.js";

const pollMs=Math.min(Math.max(Number(process.env.COMMERCE_PAYMENT_EXPIRY_POLL_MS??30000),5000),300000);
const batchSize=Math.min(Math.max(Number(process.env.COMMERCE_PAYMENT_EXPIRY_BATCH_SIZE??50),1),200);
const once=process.argv.includes("--once");
let running=true;
process.on("SIGINT",()=>running=false);
process.on("SIGTERM",()=>running=false);

async function runOnce(){
 const result=await expirePendingCommercePayments(batchSize);
 if(result.expired||result.reconciled||result.deferred)process.stdout.write(`Commerce payment expiry: expired=${result.expired} reconciled=${result.reconciled} deferred=${result.deferred}\n`);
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
