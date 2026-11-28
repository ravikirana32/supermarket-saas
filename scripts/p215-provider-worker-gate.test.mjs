import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const files=[
["backend/api/scripts/refund-retry-dispatch-worker.ts","createProviderOperationExecutor","dispatchProviderRefund"],
["backend/api/scripts/late-capture-refund-dispatch-worker.ts","createProviderOperationExecutor","dispatchProviderRefund"],
["backend/api/scripts/payment-provider-status-reconciliation-worker.ts","createProviderOperationExecutor","lookupPaymentProviderStatus"],
["backend/api/scripts/late-capture-refund-reconciliation-worker.ts","createProviderOperationExecutor","reconcileProviderRefund"],
["backend/api/src/billing/refund-recovery-service.ts","createProviderOperationExecutor","reconcileProviderRefund"],
["backend/api/scripts/refund-dispute-provider-poll-worker.ts","createProviderOperationExecutor","execute('provider.read'"]
];
for(const [path,gate,call] of files)test(path+" is wired to governed provider execution",()=>{const s=fs.readFileSync(path,"utf8");assert(s.includes(gate));assert(s.includes(call));});
