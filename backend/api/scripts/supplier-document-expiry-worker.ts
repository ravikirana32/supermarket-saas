import { QueryTypes } from "sequelize";
import { sequelize } from "../src/db/index.js";
import { runSupplierDocumentExpirySweep } from "../src/procurement/supplier-operations-service.js";

const pollMs=Math.min(Math.max(Number(process.env.SUPPLIER_DOCUMENT_EXPIRY_POLL_MS??21600000),60000),86400000);
let running=true;
process.on("SIGINT",()=>running=false);
process.on("SIGTERM",()=>running=false);
async function runOnce(){
 const tenants=await sequelize.query<{id:string}>("SELECT id FROM tenant.tenants WHERE status='active' ORDER BY id",{type:QueryTypes.SELECT});
 let checked=0,notices=0,queued=0,failed=0;
 for(const tenant of tenants){
  try{const result=await runSupplierDocumentExpirySweep(tenant.id);checked+=result.documentsChecked;notices+=result.noticesCreated;queued+=result.notificationsQueued;}
  catch(error){failed++;process.stderr.write("Supplier document expiry sweep failed for tenant "+tenant.id+": "+String(error)+"\n");}
 }
 if(checked||notices||queued||failed)process.stdout.write("Supplier document expiry: documents="+checked+" notices="+notices+" notifications="+queued+" tenantFailures="+failed+"\n");
}
try{while(running){await runOnce();await new Promise(resolve=>setTimeout(resolve,pollMs));}}
finally{await sequelize.close();}
