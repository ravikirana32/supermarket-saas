import { QueryTypes } from "sequelize";
import { sequelize } from "../src/db/index.js";
import { withTenantTransaction } from "../src/tenancy/context.js";
import { createJournalInTransaction } from "../src/finance/service.js";
const pollMs=Math.min(Math.max(Number(process.env.LATE_CAPTURE_REFUND_FINANCE_BACKFILL_POLL_MS??60000),10000),600000);
const batchSize=Math.min(Math.max(Number(process.env.LATE_CAPTURE_REFUND_FINANCE_BACKFILL_BATCH_SIZE??25),1),100);
let running=true;process.on("SIGINT",()=>running=false);process.on("SIGTERM",()=>running=false);
async function runOnce(){const tenants=await sequelize.query<{id:string}>("SELECT id FROM tenant.tenants WHERE status='active' ORDER BY id",{type:QueryTypes.SELECT});let posted=0,skipped=0,failed=0;
 for(const tenant of tenants){const rows=await withTenantTransaction(tenant.id,tx=>sequelize.query<any>(`SELECT o.id,o.provider_reference,o.amount_minor::text,o.currency_code,o.status,o.created_at
  FROM billing.payment_capture_recovery_obligations o
  WHERE o.tenant_id=:tenantId AND NOT EXISTS(SELECT 1 FROM finance.journal_entries j WHERE j.tenant_id=o.tenant_id
   AND j.source_type='late_capture_refund_liability' AND j.source_id=o.id)
  ORDER BY o.created_at,o.id LIMIT :batchSize FOR UPDATE OF o SKIP LOCKED`,{replacements:{tenantId:tenant.id,batchSize},type:QueryTypes.SELECT,transaction:tx}));
  for(const row of rows){try{await withTenantTransaction(tenant.id,async tx=>{await sequelize.query(`SELECT pg_advisory_xact_lock(hashtextextended(:lockKey,0))`,{replacements:{lockKey:`late-capture-refund-liability:${row.id}`},transaction:tx});const exists=await sequelize.query<any>(`SELECT id FROM finance.journal_entries WHERE tenant_id=:tenantId AND source_type='late_capture_refund_liability' AND source_id=:sourceId FOR UPDATE`,{replacements:{tenantId:tenant.id,sourceId:row.id},type:QueryTypes.SELECT,transaction:tx});if(exists.length)return;
   await createJournalInTransaction(tx,tenant.id,null,{entryDate:new Date(row.created_at).toISOString().slice(0,10),description:"Historical late-capture customer refund liability recognition",reference:row.provider_reference,sourceType:"late_capture_refund_liability",sourceId:row.id,currencyCode:String(row.currency_code).trim().toUpperCase(),post:true,
    lines:[{accountCode:"1020",description:"Captured funds held in processor clearing",debitMinor:row.amount_minor,creditMinor:"0"},{accountCode:"2300",description:"Customer refund payable",debitMinor:"0",creditMinor:row.amount_minor}]});});posted++;
  }catch(error){const code=error instanceof Error&&/^[A-Z0-9_:]{1,100}$/.test(error.message)?error.message:"FINANCE_BACKFILL_FAILED";if(code==="FINANCE_NOT_INITIALIZED"||code.startsWith("FINANCE_ACCOUNT_NOT_FOUND:" )||code==="JOURNAL_CURRENCY_MUST_MATCH_FUNCTIONAL_CURRENCY")skipped++;else failed++;console.warn(JSON.stringify({event:"late_capture_refund_finance_backfill_skipped",tenantId:tenant.id,obligationId:row.id,code}));}}
 }
 if(posted||skipped||failed)console.info(JSON.stringify({event:"late_capture_refund_finance_backfill",posted,skipped,failed}));
}
try{while(running){await runOnce();await new Promise(r=>setTimeout(r,pollMs));}}finally{await sequelize.close();}
