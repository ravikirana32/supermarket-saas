import { QueryTypes } from "sequelize";
import { sequelize } from "../src/db/index.js";
import { runBatchExpiryAlerts } from "../src/inventory/batch-operations-service.js";

const pollMs=Math.min(Math.max(Number(process.env.BATCH_EXPIRY_POLL_MS??3600000),60000),86400000);
const batchSize=Math.min(Math.max(Number(process.env.BATCH_EXPIRY_BATCH_SIZE??200),1),1000);
let running=true;
process.on("SIGINT",()=>{running=false;});
process.on("SIGTERM",()=>{running=false;});
async function runOnce(){
 const tenants=await sequelize.query<{id:string}>("SELECT id FROM tenant.tenants WHERE status='active' ORDER BY id",{type:QueryTypes.SELECT});
 let scanned=0,notifications=0;
 for(const tenant of tenants){
  try{const result=await runBatchExpiryAlerts(tenant.id,batchSize);scanned+=result.scanned;notifications+=result.notificationsQueued;}
  catch(error){process.stderr.write(`Batch expiry alert tenant run failed for ${tenant.id}: ${String((error as Error)?.message??error)}\n`);}
 }
 if(scanned)process.stdout.write(`Batch expiry alerts scanned=${scanned} notificationsQueued=${notifications}\n`);
}
try{while(running){await runOnce();await new Promise(resolve=>setTimeout(resolve,pollMs));}}finally{await sequelize.close();}
