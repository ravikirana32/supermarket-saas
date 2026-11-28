import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root=resolve(fileURLToPath(new URL("../../../",import.meta.url)));
const read=p=>readFileSync(resolve(root,p),"utf8");
const advanced=read("backend/api/src/billing/advanced-service.ts");
const customer=read("backend/api/src/auth/customer-routes.ts");
const mobile=read("apps/customer-mobile/App.tsx");
const contract=read("backend/api/src/billing/refund-customer-notification-contract.ts");
const worker=read("backend/api/scripts/notification-outbox-worker.mjs");
const migration=read("database/migrations/202611260074-gr07-customer-refund-notifications-history.sql");
const checks=[
 [advanced,/enqueueRefundCustomerStatusNotificationInTransaction/],
 [advanced,/commerce\.pos_refund\.status/],
 [advanced,/NULLIF\(btrim\(u\.email\)/],
 [advanced,/ON CONFLICT\(idempotency_key\) WHERE idempotency_key IS NOT NULL DO NOTHING/],
 [advanced,/customer_reference ~\* '\^\[0-9a-f\]/],
 [advanced,/refundCustomerNotificationKey\(refundIntentId,status\)/],
 [advanced,/enqueueRefundCustomerStatusNotificationInTransaction\(tx,tenantId,r\.id,"confirmed"\)/],
 [advanced,/enqueueRefundCustomerStatusNotificationInTransaction\(tx,tenantId,r\.id,"failed"\)/],
 [advanced,/enqueueRefundCustomerStatusNotificationInTransaction\(tx,tenantId,refundIntentId,"confirmed"\)/],
 [advanced,/enqueueRefundCustomerStatusNotificationInTransaction\(tx,tenantId,refundIntentId,"failed"\)/],
 [customer,/customerRegistrationRouter\.get\("\/commerce\/customer\/refunds"/],
 [customer,/user_id=:userId/],
 [customer,/b\.customer_reference=:customerId/],
 [customer,/LIMIT :limit OFFSET :offset/],
 [mobile,/commerce\/customer\/refunds/],
 [mobile,/Refund history/],
 [mobile,/Refresh orders and refunds/],
 [contract,/pos-refund-status:/],
 [contract,/INVALID_REFUND_NOTIFICATION_STATUS/],
 [worker,/EMAIL_PROVIDER_URL/],
 [worker,/SMS_PROVIDER_URL/],
 [migration,/billing_bills_customer_refund_history_idx/],
 [migration,/billing_refund_intents_adjustment_history_idx/]
];
for(let i=0;i<checks.length;i++)assert.match(checks[i][0],checks[i][1],`P86 source contract ${i+1}`);
console.log(`P86 source contract: ${checks.length}/${checks.length} PASS`);
