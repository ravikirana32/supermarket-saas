import { QueryTypes } from "sequelize";
import { sequelize } from "../src/db/index.js";
import { withTenantTransaction } from "../src/tenancy/context.js";
import { runDueSchedule } from "../src/replenishment/gr6-service.js";

const pollMs=Math.min(Math.max(Number(process.env.REPLENISHMENT_POLL_MS??60000),10000),600000);
const batchSize=Math.min(Math.max(Number(process.env.REPLENISHMENT_BATCH_SIZE??50),1),200);
let running=true;
process.on("SIGINT",()=>{running=false;});
process.on("SIGTERM",()=>{running=false;});
async function runOnce(){
 const tenants=await sequelize.query<{id:string}>("SELECT id FROM tenant.tenants WHERE status='active' ORDER BY id",{type:QueryTypes.SELECT});
 let completed=0;
 for(const tenant of tenants){
  const schedules=await withTenantTransaction(tenant.id,transaction=>sequelize.query<{id:string}>(
   `SELECT s.id FROM replenishment.schedules s WHERE s.tenant_id=:tenantId AND s.enabled=true AND
    (s.next_run_at<=now() OR EXISTS(SELECT 1 FROM replenishment.worker_runs wr WHERE wr.schedule_id=s.id AND wr.tenant_id=s.tenant_id
      AND wr.status='processing' AND wr.lease_expires_at<now()))
    ORDER BY s.next_run_at,s.id LIMIT :batchSize`,{replacements:{tenantId:tenant.id,batchSize},type:QueryTypes.SELECT,transaction}));
  for(const schedule of schedules){
   try{const result=await runDueSchedule(tenant.id,schedule.id);if(!result.skipped)completed++;}
   catch(error){process.stderr.write(`replenishment_schedule_failed tenant=${tenant.id} schedule=${schedule.id} code=${error instanceof Error?error.message:"unknown"}\n`);}
  }
 }
 if(completed)process.stdout.write(`Scheduled replenishment runs completed: ${completed}\n`);
}
try{while(running){await runOnce();await new Promise(resolve=>setTimeout(resolve,pollMs));}}
finally{await sequelize.close();}
