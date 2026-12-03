import {runCustomerRetentionBatch} from "../src/commerce/customer-privacy-admin-service.js";
import {sequelize} from "../src/db/index.js";

const pollMs=Math.min(Math.max(Number(process.env.CUSTOMER_PRIVACY_RETENTION_POLL_MS??3600000),60000),86400000);
const batchSize=Math.min(Math.max(Number(process.env.CUSTOMER_PRIVACY_RETENTION_BATCH_SIZE??200),1),1000);
const once=process.argv.includes("--once");
let running=true;
process.on("SIGINT",()=>running=false);
process.on("SIGTERM",()=>running=false);
try{
 do{
  const result=await runCustomerRetentionBatch(batchSize);
  if(result.payloadsRedacted||result.destinationsRedacted)
   process.stdout.write("Customer privacy retention: "+JSON.stringify(result)+"\n");
  if(once)break;
  await new Promise(resolve=>setTimeout(resolve,pollMs));
 }while(running);
}finally{await sequelize.close();}
