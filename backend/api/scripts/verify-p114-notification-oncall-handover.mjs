import fs from 'node:fs'; import path from 'node:path'; import assert from 'node:assert/strict';
const root=path.resolve(new URL('../../..',import.meta.url).pathname); const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const migration=read('database/migrations/202611260095-gr07-notification-alert-automatic-oncall-handover.sql');
const worker=read('backend/api/scripts/notification-alert-oncall-handover-worker.mjs');
const routes=read('backend/api/src/platform/routes.ts'); const ui=read('apps/superadmin/src/main.tsx'); const contract=read('backend/api/src/notifications/notification-alert-oncall-handover-contract.ts');
const checks=[
 ['append-only handover event type',migration.includes("'handover_uncovered'")],
 ['expired schedules only, including disabled historical shifts',worker.includes('s.ends_at<=now()')&&!worker.includes('s.tenant_id=$1 AND s.enabled=true')],
 ['one source shift processed per workflow',worker.includes('processedWorkflows.has(item.workflow_id)')&&worker.includes('ORDER BY s.ends_at DESC,w.id')],
 ['next shift starts after prior shift',worker.includes('n.starts_at>=$3')&&worker.includes('n.starts_at<=now()')],
 ['active and authorized target',worker.includes("u.status='active'")&&worker.includes("p.code='platform.notifications.delivery.manage'")],
 ['primary then backup selection',worker.includes('candidate.priority')],
 ['manual assignment preservation',worker.includes('assigned_by_user_id IS NULL')&&contract.includes('if (owner.assignedByUserId) return false')],
 ['workflow and schedule row locks',worker.includes('FOR UPDATE OF w,s SKIP LOCKED')],
 ['deterministic event idempotency',worker.includes('auto-oncall-handover:')&&worker.includes('ON CONFLICT(tenant_id,workflow_id,event_key) DO NOTHING')],
 ['no coverage evidence',worker.includes("'handover_uncovered'")&&worker.includes('auto-oncall-uncovered:')],
 ['tenant context',worker.includes("set_config('app.tenant_id'")],
 ['tenant-scoped handover history API',routes.includes('/on-call-handovers')&&routes.includes("set_config('app.tenant_id'")],
 ['manual MFA recovery path',routes.includes('handover-to-oncall')&&routes.includes('requireRecentMfa')],
 ['Superadmin handover monitoring',ui.includes('Automatic shift handover')&&ui.includes('onCallHandovers')],
 ['no customer notification dispatch',!worker.includes('notification_outbox')&&!worker.includes('sendNotification')]
];
for(const [name,ok] of checks){assert.ok(ok,`FAIL ${name}`);console.log(`PASS ${name}`)} console.log(`P114 source integration: ${checks.length}/${checks.length} PASS`);
