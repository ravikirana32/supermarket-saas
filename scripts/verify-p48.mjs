import fs from 'node:fs';
import assert from 'node:assert/strict';
const read=p=>fs.readFileSync(p,'utf8');
const route=read('backend/api/src/billing/refund-dispute-webhook.ts');
const contract=read('backend/api/src/billing/refund-dispute-webhook-contract.ts');
const service=read('backend/api/src/billing/refund-recovery-service.ts');
const server=read('backend/api/src/server.ts');
const migration=read('database/migrations/202611250065-gr07-refund-dispute-webhook-integrity.sql');
const env=read('backend/api/src/config/env.ts');
const checks=[
 ['public webhook route',route.includes('/billing/provider-disputes/webhook')],
 ['raw-body HMAC verification',route.includes('verifyRefundDisputeWebhookSignature(raw,signature')],
 ['constant-time signature compare',contract.includes('timingSafeEqual')],
 ['dedicated webhook secret',env.includes('REFUND_DISPUTE_WEBHOOK_SECRET')],
 ['public router mounted before authenticated billing router',server.indexOf('app.use("/api", refundDisputeWebhookRouter)')<server.indexOf('app.use("/api", billingAdvancedRouter)')],
 ['tenant/provider/dispute lookup',service.includes('provider_code=:providerCode')&&service.includes('provider_dispute_id=:providerDisputeId')],
 ['payload hash persisted',service.includes('provider_payload_hash')&&migration.includes('provider_payload_hash')],
 ['event ID replay compares payload hash',service.includes('prior[0].provider_payload_hash !== input.payloadHash')],
 ['migration transaction bounded',migration.trim().startsWith('BEGIN;')&&migration.trim().endsWith('COMMIT;')]
];
for(const [name,ok] of checks){console.log(`${ok?'PASS':'FAIL'} ${name}`);assert.ok(ok,name);}
console.log(`P48 static assertions: ${checks.length}/${checks.length} passed`);
