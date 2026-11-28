import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const files=[
["backend/api/src/billing/refund-provider-adapter.ts","x-provider-operation-id","context.operationId"],
["backend/api/src/billing/payment-provider-status-adapter.ts","x-provider-operation-id","context.operationId"],
["backend/api/src/billing/refund-dispute-evidence-provider-client.ts","x-provider-operation-id","context.operationId"],
["backend/api/scripts/refund-dispute-provider-poll-worker.ts","x-provider-operation-id","operationId"]
];
for(const [file,header,correlation]of files)test(file+" propagates operation correlation",()=>{const s=fs.readFileSync(file,"utf8");assert(s.includes(header));assert(s.includes(correlation));});
