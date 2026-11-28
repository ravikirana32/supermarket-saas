import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const root=new URL('../../../',import.meta.url);
const get=async p=>readFile(new URL(p,root),'utf8');
const migration=await get('database/migrations/202611260093-gr07-notification-oncall-coverage.sql');
const routes=await get('backend/api/src/platform/routes.ts');
const worker=await get('backend/api/scripts/notification-alert-escalation-worker.mjs');
const ui=await get('apps/superadmin/src/main.tsx');
const contract=await get('backend/api/src/notifications/notification-alert-oncall-contract.ts');
const checks=[
 ['schedule table tenant scoped',/CREATE TABLE IF NOT EXISTS identity\.notification_alert_oncall_schedules[\s\S]*tenant_id UUID NOT NULL/.test(migration)],
 ['primary and backup are distinct',/primary_user_id IS DISTINCT FROM backup_user_id/.test(migration)],
 ['coverage interval constrained',/CHECK\(ends_at>starts_at\)/.test(migration)],
 ['schedule forced RLS',/FORCE ROW LEVEL SECURITY/.test(migration)],
 ['append-only schedule events',/BEFORE UPDATE OR DELETE ON identity\.notification_alert_oncall_events/.test(migration)],
 ['read API permission guarded',/alerts\/on-call-schedules', requirePlatformPermission\('platform\.notifications\.delivery\.read'\)/.test(routes)],
 ['create requires recent MFA and manage permission',/post\('\/platform\/notifications\/alerts\/on-call-schedules', requireRecentMfa, requirePlatformPermission\('platform\.notifications\.delivery\.manage'\)/.test(routes)],
 ['overlapping schedules rejected',/ONCALL_SCHEDULE_CONFLICT/.test(routes)],
 ['active team member authorization checked',/ONCALL_OPERATOR_NOT_ACTIVE_OR_AUTHORIZED_FOR_TEAM/.test(routes)],
 ['disable requires reason and MFA',/on-call-schedules\/:scheduleId\/disable', requireRecentMfa/.test(routes)&&/reason:z\.string\(\)\.trim\(\)\.min\(8\)/.test(routes)],
 ['shift handover requires active scheduled operator and audit',/handover-to-oncall', requireRecentMfa/.test(routes)&&/NO_ELIGIBLE_ONCALL_OPERATOR/.test(routes)&&/eventType:'platform\.notification\.alert\.oncall_handover'/.test(routes)],
 ['worker resolves current tenant coverage',/s\.tenant_id=w\.tenant_id AND s\.enabled=true AND s\.starts_at<=now\(\) AND s\.ends_at>now\(\)/.test(worker)],
 ['worker prefers primary then backup',/ORDER BY candidate\.priority,s\.created_at DESC/.test(worker)],
 ['worker preserves existing owner',/owner_user_id=COALESCE\(owner_user_id/.test(worker)],
 ['worker records coverage source',/Automatically assigned using active on-call coverage/.test(worker)],
 ['superadmin schedule list and create UI',/on-call-schedules/.test(ui)&&/Create on-call coverage/.test(ui)],
 ['superadmin explicit shift handover action',/Handover to on-call/.test(ui)&&/handover-to-oncall/.test(ui)],
 ['contract has fail-closed backup selection',/if \(coverage\.backup\?\.active && coverage\.backup\.authorized\)/.test(contract)],
];
for(const [name,ok] of checks){assert.ok(ok, name);console.log(`PASS ${name}`)}
console.log(`P112 source integration: ${checks.length}/${checks.length} PASS`);
