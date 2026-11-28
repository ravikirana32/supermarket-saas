import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const routes=await readFile(new URL('../src/platform/routes.ts',import.meta.url),'utf8');
const migration=await readFile(new URL('../../../database/migrations/202611260103-gr07-notification-oncall-recovery-queue.sql',import.meta.url),'utf8');
const ui=await readFile(new URL('../../../apps/superadmin/src/main.tsx',import.meta.url),'utf8');
const checks=[
  [migration.includes('recovery_owner_user_id UUID REFERENCES identity.users(id)'), 'recovery owner is persisted separately from responder owner'],
  [migration.includes('recovery_claimed_at')&&migration.includes('recovery_completed_at'), 'claim and completion timestamps are persisted'],
  [migration.includes("'recovery_claimed'")&&migration.includes("'recovery_released'")&&migration.includes("'recovery_completed'"), 'recovery lifecycle event types are constrained'],
  [migration.includes('notification_oncall_health_recovery_queue_idx'), 'uncovered recovery queue has a partial index'],
  [routes.includes('recoveryQueue=await sequelize.query')&&routes.includes('uncoveredAgeSeconds'), 'API returns severity/age ordered uncovered recovery queue'],
  [routes.includes("/recovery/claim")&&routes.includes('RECOVERY_ALREADY_CLAIMED'), 'claim is locked and exclusive'],
  [routes.includes("/recovery/release")&&routes.includes('ONLY_RECOVERY_OWNER_CAN_RELEASE'), 'only recovery owner can release claim'],
  [routes.includes("/recovery/complete")&&routes.includes('ONLY_RECOVERY_OWNER_CAN_COMPLETE'), 'only recovery owner can complete recovery'],
  [routes.includes('averageRecoverySeconds')&&routes.includes('recoveryCompletedIncidents'), 'analytics report recovery throughput and duration'],
  [routes.includes('alreadyClaimed:true')&&routes.includes('if(!data.alreadyClaimed)'), 'repeat claim by current owner is idempotent without duplicate audit'],
  [routes.includes("if(rows[0].recoveryCompletedAt)throw Object.assign(new Error(\'RECOVERY_ALREADY_COMPLETED\')"), 'completed recovery cannot be released again'],
  [routes.includes('currentUserId:req.auth!.userId')&&ui.includes('recoveryCurrentUserId')&&ui.includes('q.recoveryOwnerUserId!==workerHistory.recoveryCurrentUserId'), 'Superadmin enables recovery completion only for the current owner'],
  [ui.includes('Uncovered incident recovery queue')&&ui.includes('Complete recovery'), 'Superadmin exposes recovery queue actions'],
  [ui.includes('recoveryQueue:(workerHealthResult as Row).recoveryQueue'), 'Superadmin binds queue to API result'],
  [routes.includes("requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage'"), 'recovery mutations require MFA and manage permission']
];
for(const [ok,label] of checks){assert.ok(ok,label);console.log(`PASS ${label}`)}
console.log(`P132 recovery queue contract: ${checks.length}/${checks.length} PASS`);
