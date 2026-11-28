import { QueryTypes } from "sequelize";
import { createProviderOperationExecutor } from "../src/platform/provider-operation-governance-p214.mjs";
import { sequelize } from "../src/db/index.js";
import { withTenantTransaction } from "../src/tenancy/context.js";
import { parseRefundProviderAdapterConfig,reconcileProviderRefund } from "../src/billing/refund-provider-adapter.js";
const adapters=parseRefundProviderAdapterConfig(process.env.REFUND_PROVIDER_ADAPTERS_JSON);
const pollMs=Math.min(Math.max(Number(process.env.LATE_CAPTURE_REFUND_RECONCILIATION_POLL_MS??60000),10000),600000);
const batchSize=Math.min(Math.max(Number(process.env.LATE_CAPTURE_REFUND_RECONCILIATION_BATCH_SIZE??20),1),100);
const retrySeconds=Math.min(Math.max(Number(process.env.LATE_CAPTURE_REFUND_RECONCILIATION_RETRY_SECONDS??300),30),3600);
let running=true;process.on("SIGINT",()=>running=false);process.on("SIGTERM",()=>running=false);
async function runOnce(){const tenants=await sequelize.query<{id:string}>("SELECT id FROM tenant.tenants WHERE status='active' ORDER BY id",{type:QueryTypes.SELECT});let checked=0,skipped=0,failed=0;
 for(const tenant of tenants){const rows=await withTenantTransaction(tenant.id,tx=>sequelize.query<any>(`SELECT d.id,d.obligation_id,d.provider_code,d.idempotency_key,d.provider_reference
  FROM billing.late_capture_refund_dispatches d
  LEFT JOIN LATERAL(SELECT checked_at FROM billing.late_capture_refund_reconciliation_checks c WHERE c.tenant_id=d.tenant_id AND c.dispatch_id=d.id ORDER BY checked_at DESC LIMIT 1) last ON true
  WHERE d.tenant_id=:tenantId AND d.status IN ('submitted','outcome_unknown')
   AND (last.checked_at IS NULL OR last.checked_at<=now()-(:retrySeconds * interval '1 second'))
  ORDER BY COALESCE(last.checked_at,d.updated_at),d.id LIMIT :batchSize`,{replacements:{tenantId:tenant.id,retrySeconds,batchSize},type:QueryTypes.SELECT,transaction:tx}));
  for(const row of rows){const adapter=adapters[row.provider_code];if(!adapter?.statusEndpoint||!(adapter.capabilityProfile?.supportsStatusLookup??false)){skipped++;continue;}try{const execute=createProviderOperationExecutor({tenantId:tenant.id,providerCode:row.provider_code,actorId:'system:late-capture-refund-reconciliation-worker',endpoint:adapter.statusEndpoint});const result=await reconcileProviderRefund(adapter,{refundIntentId:row.obligation_id,idempotencyKey:row.idempotency_key,providerCode:row.provider_code},execute);
   await withTenantTransaction(tenant.id,tx=>sequelize.query(`INSERT INTO billing.late_capture_refund_reconciliation_checks(tenant_id,dispatch_id,provider_code,lookup_status,provider_reference)
    VALUES(:tenantId,:dispatch,:provider,:status,:reference)`,{replacements:{tenantId:tenant.id,dispatch:row.id,provider:row.provider_code,status:result.status,reference:result.providerReference},transaction:tx}));checked++;
  }catch(error){const code=error instanceof Error&&/^[A-Z0-9_]{1,100}$/.test(error.message)?error.message:"PROVIDER_STATUS_LOOKUP_FAILED";await withTenantTransaction(tenant.id,tx=>sequelize.query(`INSERT INTO billing.late_capture_refund_reconciliation_checks(tenant_id,dispatch_id,provider_code,lookup_status,error_code)
    VALUES(:tenantId,:dispatch,:provider,'error',:code)`,{replacements:{tenantId:tenant.id,dispatch:row.id,provider:row.provider_code,code},transaction:tx}));failed++;}}
 }
 if(checked||skipped||failed)console.info(JSON.stringify({event:"late_capture_refund_reconciliation",checked,skipped,failed}));
}
try{while(running){await runOnce();await new Promise(r=>setTimeout(r,pollMs));}}finally{await sequelize.close();}
