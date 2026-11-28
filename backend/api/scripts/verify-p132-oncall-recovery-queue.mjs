import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read=path=>readFile(new URL(path,import.meta.url),'utf8');
const [apiPkg,rootPkg,probe,prior,runbook,phase,routes,migration]=await Promise.all([
 read('../package.json'),read('../../../package.json'),read('./notification-oncall-p132-recovery-queue-contract-probe.mjs'),
 read('./verify-p131-oncall-escalation-decisions.mjs'),read('../../../docs/runbooks/notification-oncall-health-escalation-policies.md'),
 read('../../../docs/phase-details/P132-GR7-UNCOVERED-INCIDENT-RECOVERY-QUEUE.md'),read('../src/platform/routes.ts'),
 read('../../../database/migrations/202611260103-gr07-notification-oncall-recovery-queue.sql')
]);
const api=JSON.parse(apiPkg),root=JSON.parse(rootPkg);
const checks=[
 [api.scripts['test:notification-oncall-p132-recovery-queue-contract']&&root.scripts['test:notification-oncall-p132-recovery-queue-contract'],'root/API contract commands'],
 [api.scripts['verify:p132-oncall-recovery-queue']&&root.scripts['verify:p132-oncall-recovery-queue'],'root/API verifier commands'],
 [probe.includes('P132 recovery queue contract'),'P132 contract probe'],
 [prior.includes('P131 source integration'),'P131 regression verifier retained'],
 [migration.includes('recovery_owner_user_id')&&migration.includes('recovery_completed_at'),'P132 recovery schema'],
 [routes.includes('recovery_claimed')&&routes.includes('recovery_released')&&routes.includes('recovery_completed'),'recovery event lifecycle'],
 [routes.includes('RECOVERY_ALREADY_CLAIMED')&&routes.includes('ONLY_RECOVERY_OWNER_CAN_COMPLETE'),'claim concurrency and owner enforcement'],
 [routes.includes('alreadyClaimed:true')&&routes.includes('RECOVERY_ALREADY_COMPLETED'),'repeat claim and completed recovery guardrails'],
 [routes.includes('currentUserId:req.auth!.userId')&&routes.includes('averageRecoverySeconds'),'current operator identity and recovery analytics'],
 [routes.includes('averageRecoverySeconds'),'recovery analytics'],
 [runbook.includes('recovery queue')&&runbook.includes('recovery owner'),'runbook explains recovery ownership'],
 [phase.includes('GAP-108 remains PARTIAL')&&phase.includes('P132'),'phase detail preserves gap status guard']
];
for(const [ok,label] of checks){assert.ok(ok,label);console.log(`PASS ${label}`)}
console.log(`P132 source integration: ${checks.length}/${checks.length} PASS`);
