import { QueryTypes } from "sequelize";
import { sequelize } from "../src/db/index.js";
import { withTenantTransaction } from "../src/tenancy/context.js";
import { cancelPendingBill } from "../src/billing/service.js";

const pollMs=Math.min(Math.max(Number(process.env.POS_PENDING_PAYMENT_POLL_MS??15000),5000),300000);
const batchSize=Math.min(Math.max(Number(process.env.POS_PENDING_PAYMENT_BATCH_SIZE??50),1),200);
let running=true;
process.on("SIGINT",()=>{running=false;});
process.on("SIGTERM",()=>{running=false;});

async function runOnce(){
 const tenants=await sequelize.query<{id:string}>(
  "SELECT id FROM tenant.tenants WHERE status='active' ORDER BY id",
  {type:QueryTypes.SELECT});
 let expired=0,partialTracked=0,partialSkipped=0,failed=0;
 for(const tenant of tenants){
  const tracked=await withTenantTransaction(tenant.id,tx=>sequelize.query<{id:string}>(`INSERT INTO billing.pending_payment_recovery_cases
    (tenant_id,bill_id,paid_minor,balance_minor,reason)
    SELECT b.tenant_id,b.id,b.paid_minor,b.balance_minor,'PARTIAL_TENDER_PAYMENT_TIMEOUT'
    FROM billing.bills b
    WHERE b.tenant_id=:tenantId AND b.status='pending_payment' AND b.paid_minor>0 AND b.balance_minor>0
     AND EXISTS(SELECT 1 FROM inventory.stock_reservations sr
      WHERE sr.tenant_id=b.tenant_id AND sr.reference_type='bill' AND sr.reference_id=b.id::text
       AND sr.status='active' AND sr.expires_at IS NOT NULL AND sr.expires_at<=now())
     AND EXISTS(SELECT 1 FROM billing.tenders t
      WHERE t.tenant_id=b.tenant_id AND t.bill_id=b.id AND t.status='confirmed')
    ON CONFLICT(tenant_id,bill_id) DO NOTHING RETURNING id`,
    {replacements:{tenantId:tenant.id},type:QueryTypes.SELECT,transaction:tx}));
  partialTracked+=tracked.length;
  const candidates=await withTenantTransaction(tenant.id,tx=>sequelize.query<{
   id:string;store_id:string;cashier_user_id:string|null;
  }>(`SELECT b.id,b.store_id,b.cashier_user_id
    FROM billing.bills b
    WHERE b.tenant_id=:tenantId AND b.status='pending_payment'
     AND EXISTS(SELECT 1 FROM inventory.stock_reservations sr
      WHERE sr.tenant_id=b.tenant_id AND sr.reference_type='bill' AND sr.reference_id=b.id::text
       AND sr.status='active' AND sr.expires_at IS NOT NULL AND sr.expires_at<=now())
     AND NOT EXISTS(SELECT 1 FROM billing.tenders t
      WHERE t.tenant_id=b.tenant_id AND t.bill_id=b.id AND t.status='confirmed')
    ORDER BY b.created_at,b.id LIMIT :batchSize`,
   {replacements:{tenantId:tenant.id,batchSize},type:QueryTypes.SELECT,transaction:tx}));
  for(const bill of candidates){
   if(!bill.cashier_user_id){failed++;process.stderr.write(`pos_pending_expiry_missing_actor tenant=${tenant.id} bill=${bill.id}\n`);continue;}
   try{
    await cancelPendingBill(tenant.id,bill.store_id,bill.id,bill.cashier_user_id);
    expired++;
   }catch(error){
    const message=error instanceof Error?error.message:"unknown";
    if(message.includes("BILL_NOT_PENDING_PAYMENT")||message.includes("BILL_HAS_CONFIRMED_TENDER_REFUND_REQUIRED"))partialSkipped++;
    else{failed++;process.stderr.write(`pos_pending_expiry_failed tenant=${tenant.id} bill=${bill.id} code=${message}\n`);}
   }
  }
 }
 if(expired||partialSkipped||failed)
  process.stdout.write(`POS pending payment expiry: cancelled=${expired} skipped_race_or_confirmed=${partialSkipped} failed=${failed}\n`);
}
try{
 while(running){await runOnce();await new Promise(resolve=>setTimeout(resolve,pollMs));}
}finally{await sequelize.close();}
