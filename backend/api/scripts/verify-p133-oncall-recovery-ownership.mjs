import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read=path=>readFile(new URL(path,import.meta.url),'utf8');
const [apiPkg,rootPkg,probe,prior,runbook,phase,routes,migration]=await Promise.all([
 read('../package.json'),read('../../../package.json'),read('./notification-oncall-p133-recovery-ownership-contract-probe.mjs'),
 read('./verify-p132-oncall-recovery-queue.mjs'),read('../../../docs/runbooks/notification-oncall-health-incidents.md'),
 read('../../../docs/phase-details/P133-GR7-RECOVERY-OWNERSHIP-HARDENING.md'),read('../src/platform/routes.ts'),
 read('../../../database/migrations/202611260104-gr07-notification-oncall-recovery-ownership-hardening.sql')
]);
const api=JSON.parse(apiPkg),root=JSON.parse(rootPkg);
const checks=[
 [api.scripts['test:notification-oncall-p133-recovery-ownership-contract']&&root.scripts['test:notification-oncall-p133-recovery-ownership-contract'],'root/API contract commands'],
 [api.scripts['verify:p133-oncall-recovery-ownership']&&root.scripts['verify:p133-oncall-recovery-ownership'],'root/API verifier commands'],
 [probe.includes('P133 recovery ownership contract'),'P133 contract probe retained'],
 [prior.includes('P132 source integration'),'P132 regression verifier retained'],
 [migration.includes('notification_oncall_recovery_policies')&&migration.includes('recovery_transferred'),'P133 migration schema and event types'],
 [routes.includes("/recovery/transfer")&&routes.includes("/recovery/reclaim-stale"),'ownership transfer and stale reclaim APIs'],
 [routes.includes('/on-call-recovery-analytics')&&routes.includes('averageCompletionSeconds'),'recovery SLA and operator analytics'],
 [runbook.includes('stale claim')&&runbook.includes('transfer'),'runbook documents transfer and stale recovery'],
 [phase.includes('GAP-108 remains PARTIAL')&&phase.includes('P133'),'phase report preserves gap status guard']
];
for(const [ok,label] of checks){assert.ok(ok,label);console.log(`PASS ${label}`)}
console.log(`P133 source integration: ${checks.length}/${checks.length} PASS`);
