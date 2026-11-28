import { QueryTypes } from "sequelize";
import { sequelize } from "../src/db/index.js";
import { processWarehouseOutboxBatch } from "../src/warehouse-ops/service.js";

const pollMs=Math.min(Math.max(Number(process.env.WAREHOUSE_OUTBOX_POLL_MS??5000),1000),120000);
const batchSize=Math.min(Math.max(Number(process.env.WAREHOUSE_OUTBOX_BATCH_SIZE??50),1),200);
const workerId=process.env.WAREHOUSE_OUTBOX_WORKER_ID??`warehouse-outbox-${process.pid}`;
let running=true;
process.on("SIGINT",()=>{running=false;});
process.on("SIGTERM",()=>{running=false;});
async function runOnce(){
 const tenants=await sequelize.query<{id:string}>(
  "SELECT id FROM tenant.tenants WHERE status='active' ORDER BY id",{type:QueryTypes.SELECT});
 let total=0;
 for(const tenant of tenants){
  try{
   const result=await processWarehouseOutboxBatch(tenant.id,batchSize,workerId);
   total+=result.processed;
  }catch(error){
   process.stderr.write(`Warehouse outbox tenant batch failed for ${tenant.id}: ${String((error as Error)?.message??error)}\n`);
  }
 }
 if(total) process.stdout.write(`Warehouse outbox operations processed: ${total}\n`);
}
try{
 while(running){await runOnce();await new Promise(resolve=>setTimeout(resolve,pollMs));}
}finally{await sequelize.close();}
