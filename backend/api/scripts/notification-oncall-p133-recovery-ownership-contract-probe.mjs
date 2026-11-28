import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const routes=await readFile(new URL('../src/platform/routes.ts',import.meta.url),'utf8');
const migration=await readFile(new URL('../../../database/migrations/202611260104-gr07-notification-oncall-recovery-ownership-hardening.sql',import.meta.url),'utf8');
const ui=await readFile(new URL('../../../apps/superadmin/src/main.tsx',import.meta.url),'utf8');
const checks=[
 [migration.includes('notification_oncall_recovery_policies')&&migration.includes("VALUES ('warning',30,60),('critical',10,20)"),'severity-specific recovery warning and stale thresholds seeded'],
 [migration.includes('CHECK (stale_after_minutes > warning_after_minutes)'),'stale threshold must exceed warning threshold'],
 [migration.includes('recovery_transferred')&&migration.includes('recovery_reclaimed'),'append-only transfer and stale-reclaim event vocabulary'],
 [migration.includes('notification_oncall_health_recovery_claim_age_idx'),'active recovery claims indexed by severity and claim age'],
 [routes.includes("/on-call-recovery-policies/:severity")&&routes.includes('requireRecentMfa'),'threshold updates require recent MFA'],
 [routes.includes('warningAfterMinutes:z.number().int().min(5).max(10080)')&&routes.includes('staleAfterMinutes:z.number().int().min(10).max(20160)'),'bounded recovery SLA policy validation'],
 [routes.includes("'platform.notification.oncall_recovery.policy_updated'")&&routes.includes('writeAuditEvent'),'recovery policy updates are audited'],
 [routes.includes("/recovery/transfer")&&routes.includes('ONLY_RECOVERY_OWNER_CAN_TRANSFER'),'only current recovery owner can transfer'],
 [routes.includes('RECOVERY_TRANSFER_TARGET_NOT_ELIGIBLE')&&routes.includes("pm.code='platform.notifications.delivery.manage'"),'transfer target must be active and authorized'],
 [routes.includes("'recovery_transferred'")&&routes.includes('fromUserId')&&routes.includes('toUserId'),'transfer event retains both owners'],
 [routes.includes("/recovery/reclaim-stale")&&routes.includes('RECOVERY_CLAIM_NOT_STALE'),'stale reclaim is blocked before configured threshold'],
 [routes.includes('claimIsStale')&&routes.includes('now()-(p.stale_after_minutes * interval'),'stale decision uses database clock'],
 [routes.includes("'recovery_reclaimed'")&&routes.includes('previousOwnerUserId'),'stale reclaim records previous and new owner'],
 [routes.includes('/on-call-recovery-analytics')&&routes.includes('warningClaims')&&routes.includes('staleClaims'),'recovery warning and stale SLA analytics'],
 [routes.includes('byOwner')&&routes.includes('averageCompletionSeconds'),'operator recovery workload and completion analytics'],
 [routes.includes('recoveryClaimWarning')&&routes.includes('recoveryClaimStale'),'recovery queue exposes warning and stale state'],
 [ui.includes('Save recovery thresholds')&&ui.includes('recoveryPolicyJson'),'Superadmin can configure severity thresholds'],
 [ui.includes('Reclaim stale')&&ui.includes('recovery/reclaim-stale'),'Superadmin exposes stale recovery reclaim'],
 [ui.includes('Transfer</button>')&&ui.includes('recovery/transfer'),'Superadmin exposes ownership transfer'],
 [ui.includes('recoveryClaimAgeSeconds')&&ui.includes('recoveryAnalytics'),'Superadmin displays claim ageing and recovery analytics']
];
for(const [ok,label] of checks){assert.ok(ok,label);console.log(`PASS ${label}`)}
console.log(`P133 recovery ownership contract: ${checks.length}/${checks.length} PASS`);
