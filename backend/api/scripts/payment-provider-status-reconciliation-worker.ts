import { QueryTypes } from "sequelize";
import { createProviderOperationExecutor } from "../src/platform/provider-operation-governance-p214.mjs";
import { sequelize } from "../src/db/index.js";
import { withTenantTransaction } from "../src/tenancy/context.js";
import { lookupPaymentProviderStatus, parsePaymentProviderStatusConfig } from "../src/billing/payment-provider-status-adapter.js";
const config=parsePaymentProviderStatusConfig(process.env.PAYMENT_PROVIDER_STATUS_ADAPTERS_JSON);
const pollMs=Math.min(Math.max(Number(process.env.PAYMENT_STATUS_RECONCILIATION_POLL_MS??30000),5000),300000);
const batchSize=Math.min(Math.max(Number(process.env.PAYMENT_STATUS_RECONCILIATION_BATCH_SIZE??25),1),100);
const minAge=Math.min(Math.max(Number(process.env.PAYMENT_STATUS_RECONCILIATION_MIN_AGE_SECONDS??120),30),86400);
const retrySeconds=Math.min(Math.max(Number(process.env.PAYMENT_STATUS_RECONCILIATION_RETRY_SECONDS??300),30),3600);
let running=true;process.on("SIGINT",()=>running=false);process.on("SIGTERM",()=>running=false);
async function runOnce(){const tenants=await sequelize.query<{id:string}>("SELECT id FROM tenant.tenants WHERE status='active' ORDER BY id",{type:QueryTypes.SELECT});let checked=0,skipped=0,failed=0;for(const tenant of tenants){const candidates=await withTenantTransaction(tenant.id,tx=>sequelize.query<any>(`SELECT t.id AS tender_id,t.provider_code,t.idempotency_key,t.amount_minor::text,t.currency_code
 FROM billing.tenders t JOIN billing.bills b ON b.id=t.bill_id AND b.tenant_id=t.tenant_id
 LEFT JOIN billing.payment_provider_status_checks c ON c.tenant_id=t.tenant_id AND c.tender_id=t.id
 WHERE t.tenant_id=:tenantId AND t.status='pending' AND t.provider_code IS NOT NULL
 AND t.created_at<=now()-(:minAge * interval '1 second')
 AND b.status='pending_payment'
 AND (c.checked_at IS NULL OR c.checked_at<=now()-(:retrySeconds * interval '1 second'))
 ORDER BY t.created_at,t.id LIMIT :batchSize`,{replacements:{tenantId:tenant.id,minAge,retrySeconds,batchSize},type:QueryTypes.SELECT,transaction:tx}));for(const row of candidates){const adapter=config[row.provider_code];if(!adapter){skipped++;continue;}try{const execute=createProviderOperationExecutor({tenantId:tenant.id,providerCode:row.provider_code,actorId:'system:payment-provider-status-reconciliation-worker',endpoint:adapter.statusEndpoint});const result=await lookupPaymentProviderStatus(adapter,{tenderId:row.tender_id,idempotencyKey:row.idempotency_key,amountMinor:row.amount_minor,currencyCode:String(row.currency_code).trim().toUpperCase()},execute);await withTenantTransaction(tenant.id,tx=>sequelize.query(`INSERT INTO billing.payment_provider_status_checks(tenant_id,tender_id,provider_code,status,provider_reference,provider_event_id,checked_at,attempt_count,last_error_code)
 VALUES(:tenantId,:tenderId,:provider,:status,:reference,:eventId,now(),1,NULL)
 ON CONFLICT(tenant_id,tender_id) DO UPDATE SET provider_code=EXCLUDED.provider_code,
 status=CASE WHEN (billing.payment_provider_status_checks.provider_reference IS NOT NULL AND EXCLUDED.provider_reference IS NOT NULL AND billing.payment_provider_status_checks.provider_reference<>EXCLUDED.provider_reference) OR (billing.payment_provider_status_checks.provider_event_id IS NOT NULL AND EXCLUDED.provider_event_id IS NOT NULL AND billing.payment_provider_status_checks.provider_event_id<>EXCLUDED.provider_event_id) OR (billing.payment_provider_status_checks.status IN ('confirmed','failed') AND billing.payment_provider_status_checks.status<>EXCLUDED.status) THEN 'unknown' ELSE EXCLUDED.status END,
 provider_reference=COALESCE(billing.payment_provider_status_checks.provider_reference,EXCLUDED.provider_reference),
 provider_event_id=COALESCE(billing.payment_provider_status_checks.provider_event_id,EXCLUDED.provider_event_id),checked_at=now(),
 attempt_count=billing.payment_provider_status_checks.attempt_count+1,
 last_error_code=CASE WHEN (billing.payment_provider_status_checks.provider_reference IS NOT NULL AND EXCLUDED.provider_reference IS NOT NULL AND billing.payment_provider_status_checks.provider_reference<>EXCLUDED.provider_reference) OR (billing.payment_provider_status_checks.provider_event_id IS NOT NULL AND EXCLUDED.provider_event_id IS NOT NULL AND billing.payment_provider_status_checks.provider_event_id<>EXCLUDED.provider_event_id) THEN 'PROVIDER_IDENTITY_CONFLICT' WHEN (billing.payment_provider_status_checks.status IN ('confirmed','failed') AND billing.payment_provider_status_checks.status<>EXCLUDED.status) THEN 'PROVIDER_STATUS_REGRESSION' ELSE NULL END,updated_at=now()`,{replacements:{tenantId:tenant.id,tenderId:row.tender_id,provider:row.provider_code,status:result.status,reference:result.providerReference,eventId:result.providerEventId},transaction:tx}));checked++;}catch(error){const code=error instanceof Error&&/^[A-Z0-9_]{1,80}$/.test(error.message)?error.message:"PAYMENT_PROVIDER_STATUS_LOOKUP_UNAVAILABLE";await withTenantTransaction(tenant.id,tx=>sequelize.query(`INSERT INTO billing.payment_provider_status_checks(tenant_id,tender_id,provider_code,status,checked_at,attempt_count,last_error_code)
 VALUES(:tenantId,:tenderId,:provider,'unknown',now(),1,:code)
 ON CONFLICT(tenant_id,tender_id) DO UPDATE SET status='unknown',checked_at=now(),attempt_count=billing.payment_provider_status_checks.attempt_count+1,last_error_code=:code,updated_at=now()`,{replacements:{tenantId:tenant.id,tenderId:row.tender_id,provider:row.provider_code,code},transaction:tx}));failed++;}}}if(checked||skipped||failed)process.stdout.write(`Payment provider status reconciliation: checked=${checked} skipped_unconfigured=${skipped} failed=${failed}\n`);}
try{while(running){await runOnce();await new Promise(r=>setTimeout(r,pollMs));}}finally{await sequelize.close();}
