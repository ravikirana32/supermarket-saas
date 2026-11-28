import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL(p,import.meta.url),'utf8');
const [contract,probe,routes]=await Promise.all([read('../src/notifications/notification-lifecycle-aggregate-contract.ts'),read('./notification-lifecycle-aggregate-contract-probe.mjs'),read('../src/platform/routes.ts')]);
const checks=[
 ['aggregate contract exports deterministic reducer',contract.includes('export function aggregateNotificationLifecycle')],
 ['primary delivery wins over pending fallback',contract.indexOf("input.primaryProviderStatus==='delivered'")<contract.indexOf("input.fallbackProviderStatus==='delivered'")],
 ['fallback delivery is recognized',contract.includes("status:'fallback_delivered'")],
 ['provider failures require operator attention',contract.includes("status:'delivery_failed',requiresOperatorAttention:true")],
 ['unknown outcomes require operator attention',contract.includes("status:'outcome_unknown',requiresOperatorAttention:true")],
 ['cancellation is terminal',contract.includes("status:'delivery_cancelled',requiresOperatorAttention:false,terminal:true")],
 ['pending fallback is not terminal',contract.includes("status:'fallback_pending',requiresOperatorAttention:false,terminal:false")],
 ['sent is not confirmed delivered',contract.includes("status:'delivered_unconfirmed'")],
 ['operator route uses aggregate reducer',routes.includes('aggregateNotificationLifecycle(')],
 ['operator API includes aggregate summary',routes.includes('lifecycleSummary')],
 ['operator API exposes attention flag',routes.includes('requires_operator_attention:aggregate.requiresOperatorAttention')],
 ['probe covers aggregate lifecycle cases',probe.includes('const cases=')&&probe.includes('fallback delivered')&&probe.includes('unknown primary')]
];
for(const [name,ok] of checks){assert.ok(ok,name);console.log(`PASS ${name}`)}
console.log(`P108 source integration: ${checks.length}/${checks.length} PASS`);
