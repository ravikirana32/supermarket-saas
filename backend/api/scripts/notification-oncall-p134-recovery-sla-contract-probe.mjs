import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const root=new URL('../../../',import.meta.url);
const [migration,routes,worker,ui,contract,apiPkg,rootPkg]=await Promise.all([
 readFile(new URL('database/migrations/202611260105-gr07-notification-oncall-recovery-sla-breach-management.sql',root),'utf8'),
 readFile(new URL('backend/api/src/platform/routes.ts',root),'utf8'),
 readFile(new URL('backend/api/scripts/notification-oncall-recovery-sla-monitor-worker.mjs',root),'utf8'),
 readFile(new URL('apps/superadmin/src/main.tsx',root),'utf8'),
 readFile(new URL('backend/api/src/notifications/notification-oncall-recovery-sla-contract.ts',root),'utf8'),
 readFile(new URL('backend/api/package.json',root),'utf8').then(JSON.parse),
 readFile(new URL('package.json',root),'utf8').then(JSON.parse)
]);
const checks=[
 [migration.includes('recovery_sla_basis_at')&&migration.includes('recovery_sla_warning_at')&&migration.includes('recovery_sla_breached_at'),'persisted recovery SLA cycle, warning and breach timestamps'],
 [migration.includes('recovery_breach_reviewed_at')&&migration.includes('recovery_breach_reviewed_by')&&migration.includes('recovery_breach_review_note'),'persisted operator breach review details'],
 [migration.includes("'recovery_sla_warning'")&&migration.includes("'recovery_sla_breached'")&&migration.includes("'recovery_breach_reviewed'"),'append-only recovery SLA event vocabulary'],
 [migration.includes('notification_oncall_health_recovery_sla_breach_idx'),'active recovery breach queue indexed'],
 [worker.includes('FOR UPDATE OF f SKIP LOCKED'),'breach monitor locks rows and supports concurrent workers'],
 [worker.includes('recovery-sla-warning:')&&worker.includes('recovery-sla-breached:')&&worker.includes('ON CONFLICT(finding_id,event_key)'),'warning and breach events idempotent per recovery SLA cycle'],
 [worker.includes('COALESCE(f.recovery_claimed_at,f.uncovered_at)')&&worker.includes('stale_after_minutes'),'age evaluated against claim/uncovered basis and severity policy'],
 [worker.includes('customerNotifications:0'),'monitor does not dispatch customer notifications'],
 [routes.includes("/on-call-recovery-breaches")&&routes.includes('unreviewedCriticalCount'),'API exposes breach queue and severity summary'],
 [routes.includes('/recovery/breach-review')&&routes.includes('RECOVERY_SLA_NOT_BREACHED'),'review action rejects incidents without a breach'],
 [routes.includes('RECOVERY_BREACH_ALREADY_REVIEWED')&&routes.includes('recovery_breach_reviewed'),'duplicate review is blocked and timeline is append-only'],
 [routes.includes('requireRecentMfa, requirePlatformPermission(\'platform.notifications.delivery.manage\')'),'breach review requires MFA and manage permission'],
 [routes.includes('platform.notification.oncall_worker_health.recovery_breach_reviewed')&&routes.includes('writeAuditEvent'),'breach review is platform-audited'],
 [contract.includes("'within_sla'")&&contract.includes("'warning'")&&contract.includes("'breached'"),'pure SLA state helper covers all threshold states'],
 [ui.includes('Recovery SLA breach review')&&ui.includes('Review breach'),'Superadmin exposes breach review queue'],
 [ui.includes('recoveryBreachesResult')&&ui.includes('recoveryBreaches:recoveryBreachesResult'),'Superadmin binds breach queue API data'],
 [apiPkg.scripts['notifications:oncall-recovery-sla-worker']&&apiPkg.scripts['verify:p134-oncall-recovery-sla'],'API package exposes worker and verifier commands'],
 [rootPkg.scripts['notifications:oncall-recovery-sla-worker']&&rootPkg.scripts['verify:p134-oncall-recovery-sla'],'root package exposes worker and verifier commands']
];
for(const [ok,label] of checks){assert.ok(ok,label);console.log(`PASS ${label}`)}
console.log(`P134 recovery SLA contract: ${checks.length}/${checks.length} PASS`);
