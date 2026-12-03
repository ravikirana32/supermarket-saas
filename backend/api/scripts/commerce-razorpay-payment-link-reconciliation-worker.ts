import {QueryTypes} from "sequelize";
import {sequelize} from "../src/db/index.js";
import {withTenantTransaction} from "../src/tenancy/context.js";
import {createProviderOperationExecutor} from "../src/platform/provider-operation-governance-p214.mjs";
import {reconcileRazorpayPaymentLinkStatus} from "../src/commerce/razorpay-payment-service.js";
import {confirmOrderPayment} from "../src/commerce/service.js";

const pollMs=Math.min(Math.max(Number(process.env.COMMERCE_RAZORPAY_RECONCILIATION_POLL_MS??30000),5000),300000);
const batchSize=Math.min(Math.max(Number(process.env.COMMERCE_RAZORPAY_RECONCILIATION_BATCH_SIZE??25),1),100);
const minAge=Math.min(Math.max(Number(process.env.COMMERCE_RAZORPAY_RECONCILIATION_MIN_AGE_SECONDS??120),30),3600);
const retrySeconds=Math.min(Math.max(Number(process.env.COMMERCE_RAZORPAY_RECONCILIATION_RETRY_SECONDS??300),30),3600);
const once=process.argv.includes("--once");let running=true;
process.on("SIGINT",()=>running=false);process.on("SIGTERM",()=>running=false);

async function record(tenantId:string,row:any,status:string,reference:string|null,eventId:string|null,errorCode:string|null){
 const delay=status==="pending"?120:status==="expired"?600:status==="captured"?86400:retrySeconds;
 await withTenantTransaction(tenantId,tx=>sequelize.query(`INSERT INTO commerce.order_payment_reconciliation_checks
  (tenant_id,payment_id,provider_session_id,status,provider_reference,provider_event_id,checked_at,next_check_at,attempt_count,last_error_code)
  VALUES(:tenantId,:paymentId,:sessionId,:status,:reference,:eventId,now(),now()+(:delay * interval '1 second'),1,:error)
  ON CONFLICT(tenant_id,payment_id,provider_session_id) DO UPDATE SET status=EXCLUDED.status,
   provider_reference=COALESCE(commerce.order_payment_reconciliation_checks.provider_reference,EXCLUDED.provider_reference),
   provider_event_id=COALESCE(commerce.order_payment_reconciliation_checks.provider_event_id,EXCLUDED.provider_event_id),
   checked_at=now(),next_check_at=EXCLUDED.next_check_at,
   attempt_count=commerce.order_payment_reconciliation_checks.attempt_count+1,
   last_error_code=EXCLUDED.last_error_code,updated_at=now()`,
  {replacements:{tenantId,paymentId:row.paymentId,sessionId:row.providerSessionId,status,reference,eventId,delay,error:errorCode},transaction:tx}));
}
async function runOnce(){
 const tenants=await sequelize.query<{id:string}>(`SELECT id FROM tenant.tenants WHERE status='active' ORDER BY id`,{type:QueryTypes.SELECT});
 let examined=0,captured=0,pending=0,expired=0,failed=0;
 for(const tenant of tenants){
  const rows=await withTenantTransaction(tenant.id,async tx=>{
   const candidates=await sequelize.query<any>(`SELECT p.id AS "paymentId",p.provider_session_id AS "providerSessionId",
    p.amount_minor::text AS "amountMinor",p.currency_code AS "currencyCode",p.status AS "paymentStatus",
    o.id AS "orderId",p.provider_code AS "providerCode"
    FROM commerce.order_payments p JOIN commerce.orders o ON o.id=p.order_id AND o.tenant_id=p.tenant_id
    LEFT JOIN commerce.order_payment_reconciliation_checks c ON c.tenant_id=p.tenant_id
     AND c.payment_id=p.id AND c.provider_session_id=p.provider_session_id
    WHERE p.tenant_id=:tenantId AND p.provider_code='razorpay' AND p.provider_session_id IS NOT NULL
     AND p.status IN ('pending','failed') AND p.session_created_at<=now()-(:minAge * interval '1 second')
     AND COALESCE(c.next_check_at,p.session_created_at+(:minAge * interval '1 second'))<=now()
     AND COALESCE(o.expires_at,p.session_expires_at)+interval '24 hours'>=now()
    ORDER BY p.session_created_at,p.id LIMIT :batchSize FOR UPDATE OF p SKIP LOCKED`,
    {replacements:{tenantId:tenant.id,minAge,batchSize},type:QueryTypes.SELECT,transaction:tx});
   for(const row of candidates){
    await sequelize.query(`INSERT INTO commerce.order_payment_reconciliation_checks
     (tenant_id,payment_id,provider_session_id,status,checked_at,next_check_at,attempt_count)
     VALUES(:tenantId,:paymentId,:sessionId,'unknown',now(),now()+interval '5 minutes',0)
     ON CONFLICT(tenant_id,payment_id,provider_session_id) DO UPDATE SET
      next_check_at=now()+interval '5 minutes',updated_at=now()
      WHERE commerce.order_payment_reconciliation_checks.status<>'captured'`,
     {replacements:{tenantId:tenant.id,paymentId:row.paymentId,sessionId:row.providerSessionId},transaction:tx});
   }
   return candidates;
  });
  for(const row of rows){
   examined++;
   try{
    const execute=createProviderOperationExecutor({tenantId:tenant.id,providerCode:"razorpay",
     actorId:"system:commerce-razorpay-payment-link-reconciliation-worker",
     endpoint:"https://api.razorpay.com/v1/payment_links/"+encodeURIComponent(row.providerSessionId)});
    const result=await reconcileRazorpayPaymentLinkStatus({keyId:process.env.RAZORPAY_KEY_ID??"",
     keySecret:process.env.RAZORPAY_KEY_SECRET??"",paymentLinkId:row.providerSessionId,
     tenantId:tenant.id,paymentId:row.paymentId,orderId:row.orderId,amountMinor:row.amountMinor,
     currencyCode:String(row.currencyCode).trim().toUpperCase(),execute});
    if(result.status==="captured"&&result.providerReference&&result.providerEventId&&result.payloadHash){
     await confirmOrderPayment(tenant.id,{paymentId:row.paymentId,providerCode:"razorpay",
      providerEventId:result.providerEventId,providerReference:result.providerReference,
      amountMinor:row.amountMinor,currencyCode:String(row.currencyCode).trim().toUpperCase(),
      payloadHash:result.payloadHash,success:true,providerSessionId:row.providerSessionId});
     await record(tenant.id,row,"captured",result.providerReference,result.providerEventId,null);captured++;
    }else if(result.status==="expired"){
     await record(tenant.id,row,"expired",null,null,null);expired++;
    }else{
     await record(tenant.id,row,"pending",null,null,null);pending++;
    }
   }catch(error:any){
    const code=error instanceof Error&&/^[A-Z0-9_]{1,100}$/.test(error.message)?error.message:"RAZORPAY_PAYMENT_LINK_RECONCILIATION_UNAVAILABLE";
    await record(tenant.id,row,"unknown",null,null,code);failed++;
   }
  }
 }
 if(examined)process.stdout.write(`Commerce Razorpay Payment Link reconciliation: examined=${examined} captured=${captured} pending=${pending} expired=${expired} unknown=${failed}\\n`);
}
try{do{await runOnce();if(once)break;await new Promise(resolve=>setTimeout(resolve,pollMs));}while(running);}finally{await sequelize.close();}
