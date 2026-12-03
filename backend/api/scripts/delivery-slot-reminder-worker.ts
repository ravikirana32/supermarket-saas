import {QueryTypes} from "sequelize";
import {sequelize} from "../src/db/index.js";
import {queueDeliverySlotReminderBatch} from "../src/delivery/notification-service.js";

const pollMs=Math.min(Math.max(Number(process.env.DELIVERY_SLOT_REMINDER_POLL_MS??60000),10000),900000);
const batchSize=Math.min(Math.max(Number(process.env.DELIVERY_SLOT_REMINDER_BATCH_SIZE??50),1),200);
const once=process.argv.includes("--once");let running=true;
process.on("SIGINT",()=>{running=false;});process.on("SIGTERM",()=>{running=false;});
try{
 do{
  const tenants=await sequelize.query<any>("SELECT id FROM tenant.tenants WHERE status='active' ORDER BY id",{type:QueryTypes.SELECT});
  for(const tenant of tenants){
   try{const result=await queueDeliverySlotReminderBatch(tenant.id,batchSize);if(result.processed)process.stdout.write("delivery_slot_reminders "+JSON.stringify({tenantId:tenant.id,...result})+"\n");}
   catch(error){process.stderr.write("delivery_slot_reminder_batch_failed "+String(error).slice(0,200)+"\n");}
  }
  if(once)break;
  await new Promise(resolve=>setTimeout(resolve,pollMs));
 }while(running);
}finally{await sequelize.close();}
