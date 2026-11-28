import { QueryTypes } from "sequelize";
import { sequelize } from "../src/db/index.js";
import { expireReservations } from "../src/inventory/service.js";

const pollMs=Math.min(Math.max(Number(process.env.INVENTORY_RESERVATION_POLL_MS??30000),5000),300000);
const batchSize=Math.min(Math.max(Number(process.env.INVENTORY_RESERVATION_BATCH_SIZE??100),1),500);
let running=true;
process.on("SIGINT",()=>{running=false;});
process.on("SIGTERM",()=>{running=false;});

async function runOnce(){
  const tenants=await sequelize.query<{id:string}>(
    "SELECT id FROM tenant.tenants WHERE status='active' ORDER BY id",
    {type:QueryTypes.SELECT});
  let total=0;
  for(const tenant of tenants){
    const result=await expireReservations(tenant.id,batchSize);
    total+=result.expired;
  }
  if(total>0) process.stdout.write(`Expired inventory reservations: ${total}\n`);
}
try{
  while(running){
    await runOnce();
    await new Promise(resolve=>setTimeout(resolve,pollMs));
  }
} finally {
  await sequelize.close();
}
