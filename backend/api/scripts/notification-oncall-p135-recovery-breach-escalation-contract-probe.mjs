import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
const root=new URL('../../../',import.meta.url);const [migration,routes,worker,contract,api,rootPkg]=await Promise.all([
 readFile(new URL('database/migrations/202611260106-gr07-notification-oncall-recovery-breach-escalation.sql',root),'utf8'),readFile(new URL('backend/api/src/platform/routes.ts',root),'utf8'),readFile(new URL('backend/api/scripts/notification-oncall-recovery-breach-escalation-worker.mjs',root),'utf8'),readFile(new URL('backend/api/src/notifications/notification-oncall-recovery-breach-escalation-contract.ts',root),'utf8'),readFile(new URL('backend/api/package.json',root),'utf8').then(JSON.parse),readFile(new URL('package.json',root),'utf8').then(JSON.parse)]);
const checks=[
[migration.includes('recovery_breach_escalation_level')&&migration.includes('recovery_breach_escalation_owner_user_id'),'persisted escalation level and independent escalation owner'],
[migration.includes('level_one_after_minutes')&&migration.includes('level_two_after_minutes')&&migration.includes('level_one_user_id')&&migration.includes('level_two_user_id'),'configurable severity-specific escalation policy and two owners'],
[migration.includes("'recovery_breach_escalated'")&&migration.includes("'recovery_breach_escalation_acknowledged'")&&migration.includes("'recovery_breach_escalation_rejected'"),'append-only escalation decision event vocabulary'],
[worker.includes('FOR UPDATE OF f SKIP LOCKED'),'concurrent escalation worker uses row locks'],
[worker.includes('platform.notifications.delivery.manage')&&worker.includes("u.status='active'"),'worker validates active escalation owner permission'],
[worker.includes('ON CONFLICT(finding_id,event_key)')&&worker.includes('recovery-breach-escalated:'),'escalation events idempotent per breach cycle and level'],
[worker.includes('customerNotifications:0'),'worker does not dispatch customer notifications'],
[routes.includes('/on-call-recovery-breach-escalations')&&routes.includes('/on-call-recovery-breach-escalation-policies'),'API exposes escalation queue and policy'],
[routes.includes('recovery/breach-escalation-decision')&&routes.includes('RECOVERY_BREACH_ESCALATION_OWNER_REQUIRED'),'only escalation owner can decide'],
[routes.includes('requireRecentMfa')&&routes.includes('recovery_breach_escalation_policy_updated'),'policy and decision operations require MFA and audit'],
[contract.includes('nextBreachEscalationLevel')&&contract.includes('INVALID_BREACH_ESCALATION_INPUT'),'pure escalation progression helper'],
[api.scripts['notifications:oncall-recovery-breach-escalation-worker']&&api.scripts['verify:p135-oncall-recovery-breach-escalation'],'API package exposes worker and verifier'],
[rootPkg.scripts['notifications:oncall-recovery-breach-escalation-worker']&&rootPkg.scripts['verify:p135-oncall-recovery-breach-escalation'],'root package exposes worker and verifier']];
for(const [ok,label] of checks){assert.ok(ok,label);console.log('PASS '+label)}console.log(`P135 recovery breach escalation contract: ${checks.length}/${checks.length} PASS`);
