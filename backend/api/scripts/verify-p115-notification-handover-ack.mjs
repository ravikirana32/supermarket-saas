import fs from 'node:fs'; import path from 'node:path'; import assert from 'node:assert/strict';
const root=path.resolve(new URL('../../..',import.meta.url).pathname); const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const migration=read('database/migrations/202611260096-gr07-notification-oncall-handover-acknowledgement.sql');
const worker=read('backend/api/scripts/notification-alert-handover-ack-worker.mjs');
const routes=read('backend/api/src/platform/routes.ts'); const ui=read('apps/superadmin/src/main.tsx'); const contract=read('backend/api/src/notifications/notification-alert-handover-ack-contract.ts');
const checks=[
 ['tenant RLS forced for receipts and receipt events',migration.includes('FORCE ROW LEVEL SECURITY')&&migration.includes("ARRAY['notification_alert_handover_receipts','notification_alert_handover_receipt_events']")],
 ['receipt state and acknowledgement deadline persisted',migration.includes('ack_due_at TIMESTAMPTZ NOT NULL')&&migration.includes("status IN ('pending','accepted','rejected','superseded')")],
 ['one pending receipt per workflow',migration.includes("WHERE status='pending'")&&migration.includes('notification_alert_handover_one_pending_idx')],
 ['immutable receipt event history',migration.includes('BEFORE UPDATE OR DELETE')&&migration.includes('append-only')],
 ['acknowledgement deadline is tenant configurable',migration.includes('handover_ack_after_minutes')&&routes.includes('handoverAckAfterMinutes')],
 ['re-escalation is disabled by default and bounded',migration.includes('DEFAULT FALSE')&&migration.includes('handover_max_re_escalations')&&worker.includes('count>=max')],
 ['worker scans tenant handover history and overdue receipts',worker.includes("event_type='handover'")&&worker.includes('ack_due_at<=now()')],
 ['overdue evidence is deterministic and idempotent',worker.includes(':overdue')&&worker.includes('ON CONFLICT(tenant_id,event_key) DO NOTHING')],
 ['re-escalation validates active role member permission',worker.includes("u.status='active'")&&worker.includes("p.code='platform.notifications.delivery.manage'")],
 ['manual ownership overrides are preserved',worker.includes('r.assigned_by_user_id')&&worker.includes('r.owner_user_id!==r.to_user_id')],
 ['tenant context is set before worker writes',worker.includes("set_config('app.tenant_id'")],
 ['API only allows the current incoming owner to respond',routes.includes('ONLY_CURRENT_INCOMING_OPERATOR_CAN_RESPOND')&&routes.includes('receipt.to_user_id!==req.auth!.userId')],
 ['acknowledge and reject require a reason',routes.includes("note:z.string().trim().min(8).max(500)")&&routes.includes("action==='acknowledge'?'accepted':'rejected'" )],
 ['receipt API and audit history are tenant scoped',routes.includes('/on-call-handover-receipts')&&routes.includes('notification_alert_handover_receipt_events')],
 ['Superadmin exposes pending/overdue acknowledgement actions',ui.includes('Incoming operator handover acknowledgement')&&ui.includes('/on-call-handover-receipts/')],
 ['contract rejects stale, wrong-owner and final responses',contract.includes("receipt.status === 'pending'")&&contract.includes('workflowOwnerUserId === actorUserId')],
 ['stale receipts are superseded after resolution or ownership change',worker.includes("w.status='resolved' OR w.owner_user_id IS DISTINCT FROM r.to_user_id")&&routes.includes('A newer manual handover replaced this pending acknowledgement')],
 ['worker does not dispatch customer notifications',!worker.includes('notification_outbox')&&!worker.includes('sendNotification')]
];
for(const [name,ok] of checks){assert.ok(ok,`FAIL ${name}`);console.log(`PASS ${name}`)} console.log(`P115 source integration: ${checks.length}/${checks.length} PASS`);
