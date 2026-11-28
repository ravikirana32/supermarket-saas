import pg from 'pg';
import { withTenantWorkerTransaction } from './notification-oncall-worker-retry.mjs';
import { createOnCallWorkerLifecycle } from './notification-oncall-worker-lifecycle.mjs';
import { createOnCallWorkerTelemetry } from './notification-oncall-worker-observability.mjs';
const { Pool } = pg;
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 3, ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : undefined });
const lifecycle = createOnCallWorkerLifecycle(pool, { workerName: 'oncall-handover-ack' });
const telemetry = createOnCallWorkerTelemetry({ workerName: 'oncall-handover-ack', pool });
await telemetry.start();
let runOutcome = 'failed';
const stats = { tenants: 0, receiptsCreated: 0, overdue: 0, reEscalated: 0, noBackup: 0, capacityBlocked: 0 };
try {
 const { rows: tenants } = await pool.query(`SELECT tenant_id FROM identity.notification_alert_workflow_events WHERE event_type='handover' AND occurred_at>=now()-interval '8 days' UNION SELECT tenant_id FROM identity.notification_alert_handover_receipts WHERE status='pending' AND ack_due_at<=now()`);
 for (const { tenant_id: tenantId } of tenants) {
  if (lifecycle.shouldStop()) break;
  const statsBeforeTenant = { ...stats };
  await telemetry.batchStarted(tenantId);
  const batchStartedAt = telemetry.now();
  try {
  await withTenantWorkerTransaction(pool, tenantId, async c => {
   await c.query("SELECT set_config('app.tenant_id',$1,true)",[tenantId]);
   const created = await c.query(`INSERT INTO identity.notification_alert_handover_receipts
    (tenant_id,workflow_id,handover_event_id,from_user_id,to_user_id,team_role_id,ack_due_at,re_escalation_count)
    SELECT DISTINCT ON (e.workflow_id) e.tenant_id,e.workflow_id,e.id,NULLIF(e.metadata->>'previousOwnerUserId','')::uuid,
      NULLIF(e.metadata->>'newOwnerUserId','')::uuid,
      COALESCE(NULLIF(e.metadata->>'teamRoleId','')::uuid,s.team_role_id),
      e.occurred_at+make_interval(mins=>COALESCE(ep.handover_ack_after_minutes,15)),
      COALESCE((e.metadata->>'reEscalationCount')::int,0)
    FROM identity.notification_alert_workflow_events e
    LEFT JOIN identity.notification_alert_oncall_schedules s ON s.tenant_id=e.tenant_id AND s.id=NULLIF(e.metadata->>'scheduleId','')::uuid
    LEFT JOIN identity.notification_alert_escalation_policies ep ON ep.tenant_id=e.tenant_id
    WHERE e.tenant_id=$1 AND e.event_type='handover' AND e.occurred_at>=now()-interval '8 days'
      AND NULLIF(e.metadata->>'newOwnerUserId','') IS NOT NULL
      AND COALESCE(NULLIF(e.metadata->>'teamRoleId','')::uuid,s.team_role_id) IS NOT NULL
      AND NOT EXISTS(SELECT 1 FROM identity.notification_alert_handover_receipts r WHERE r.tenant_id=e.tenant_id AND r.workflow_id=e.workflow_id AND r.status='pending')
    ORDER BY e.workflow_id,e.occurred_at DESC
    ON CONFLICT DO NOTHING RETURNING id,tenant_id`,[tenantId]);
   for (const r of created.rows) await c.query(`INSERT INTO identity.notification_alert_handover_receipt_events(tenant_id,receipt_id,event_type,event_key,note)
    VALUES($1,$2,'created',$3,'Incoming operator acknowledgement requested') ON CONFLICT(tenant_id,event_key) DO NOTHING`,[tenantId,r.id,`handover-receipt:${r.id}:created`]);
   stats.receiptsCreated += created.rowCount;
   const stale = await c.query(`UPDATE identity.notification_alert_handover_receipts r SET status='superseded',updated_at=now()
    FROM identity.notification_alert_workflows w WHERE r.tenant_id=$1 AND w.tenant_id=r.tenant_id AND w.id=r.workflow_id
      AND r.status='pending' AND (w.status='resolved' OR w.owner_user_id IS DISTINCT FROM r.to_user_id) RETURNING r.id`,[tenantId]);
   for (const r of stale.rows) await c.query(`INSERT INTO identity.notification_alert_handover_receipt_events(tenant_id,receipt_id,event_type,event_key,note)
    VALUES($1,$2,'superseded',$3,'The alert was resolved or its ownership changed before the handover was acknowledged') ON CONFLICT(tenant_id,event_key) DO NOTHING`,[tenantId,r.id,`handover-receipt:${r.id}:superseded:state-change`]);
   const { rows } = await c.query(`SELECT r.*,w.owner_user_id,w.assigned_by_user_id,w.status AS workflow_status,ep.handover_re_escalation_enabled,ep.handover_max_re_escalations
    FROM identity.notification_alert_handover_receipts r
    JOIN identity.notification_alert_workflows w ON w.id=r.workflow_id AND w.tenant_id=r.tenant_id
    LEFT JOIN identity.notification_alert_escalation_policies ep ON ep.tenant_id=r.tenant_id
    WHERE r.tenant_id=$1 AND r.status='pending' AND r.ack_due_at<=now()
    ORDER BY r.ack_due_at LIMIT 200 FOR UPDATE OF r,w SKIP LOCKED`,[tenantId]);
   for (const r of rows) {
    if (!r.overdue_at) {
     await c.query(`UPDATE identity.notification_alert_handover_receipts SET overdue_at=now(),updated_at=now() WHERE id=$1 AND tenant_id=$2 AND overdue_at IS NULL`,[r.id,tenantId]);
     await c.query(`INSERT INTO identity.notification_alert_handover_receipt_events(tenant_id,receipt_id,event_type,event_key,note,metadata)
      VALUES($1,$2,'overdue',$3,'Incoming operator did not acknowledge the handover before its deadline',jsonb_build_object('ackDueAt',$4::text)) ON CONFLICT(tenant_id,event_key) DO NOTHING`,[tenantId,r.id,`handover-receipt:${r.id}:overdue`,r.ack_due_at]);
     stats.overdue++;
    }
    const max=Number(r.handover_max_re_escalations??1), count=Number(r.re_escalation_count??0);
    if (!r.handover_re_escalation_enabled || count>=max || r.workflow_status==='resolved' || r.assigned_by_user_id || r.owner_user_id!==r.to_user_id) continue;
    // Use the same tenant/team transaction lock as shift handover so both worker
    // paths serialize aggregate workload reads and capacity-consuming assignments.
    await c.query(`SELECT pg_advisory_xact_lock(hashtextextended('notification-oncall-capacity:' || $1::text || ':' || $2::text, 0))`,[tenantId,r.team_role_id]);
    const target = await c.query(`SELECT s.id AS schedule_id,s.team_role_id,u.id AS user_id,CASE WHEN u.id=s.primary_user_id THEN 'primary' ELSE 'backup' END AS source,
        COALESCE(load.open_alerts,0)::int AS open_alerts,COALESCE(policy.max_open_alerts,5)::int AS capacity
      FROM identity.notification_alert_oncall_schedules s
      CROSS JOIN LATERAL (VALUES(s.primary_user_id),(s.backup_user_id)) v(user_id)
      JOIN identity.users u ON u.id=v.user_id AND u.status='active'
      JOIN identity.user_roles ur ON ur.user_id=u.id AND ur.role_id=s.team_role_id
      JOIN identity.role_permissions rp ON rp.role_id=ur.role_id
      JOIN identity.permissions p ON p.id=rp.permission_id AND p.code='platform.notifications.delivery.manage'
      LEFT JOIN identity.notification_alert_oncall_capacity_policies policy ON policy.tenant_id=s.tenant_id AND policy.team_role_id=s.team_role_id AND policy.enabled=true
      LEFT JOIN LATERAL (SELECT count(*)::int AS open_alerts FROM identity.notification_alert_workflows ow WHERE ow.tenant_id=s.tenant_id AND ow.owner_user_id=u.id AND ow.status<>'resolved') load ON true
      WHERE s.tenant_id=$1 AND s.team_role_id=$2 AND s.enabled=true AND s.starts_at<=now() AND s.ends_at>now()
        AND u.id<>$3 AND COALESCE(load.open_alerts,0)<COALESCE(policy.max_open_alerts,5)
      ORDER BY (COALESCE(load.open_alerts,0)::numeric/COALESCE(policy.max_open_alerts,5)),COALESCE(load.open_alerts,0),CASE WHEN u.id=s.backup_user_id THEN 0 ELSE 1 END,s.created_at DESC LIMIT 1 FOR UPDATE OF s,u SKIP LOCKED`,[tenantId,r.team_role_id,r.to_user_id]);
    const next=target.rows[0];
    if (!next) { stats.noBackup++; stats.capacityBlocked++; await c.query(`INSERT INTO identity.notification_alert_handover_receipt_events(tenant_id,receipt_id,event_type,event_key,note,metadata) VALUES($1,$2,'capacity_blocked',$3,'No eligible alternate on-call operator had available configured capacity for re-escalation',jsonb_build_object('reason','capacity_or_eligibility_unavailable','teamRoleId',$4::text)) ON CONFLICT(tenant_id,event_key) DO NOTHING`,[tenantId,r.id,`handover-receipt:${r.id}:capacity-blocked`,r.team_role_id]); continue; }
    const updated=await c.query(`UPDATE identity.notification_alert_workflows SET owner_user_id=$1,assigned_by_user_id=NULL,assigned_at=now(),updated_at=now()
      WHERE id=$2 AND tenant_id=$3 AND status<>'resolved' AND owner_user_id=$4 RETURNING id`,[next.user_id,r.workflow_id,tenantId,r.to_user_id]);
    if (!updated.rowCount) continue;
    await c.query(`UPDATE identity.notification_alert_handover_receipts SET status='superseded',updated_at=now() WHERE id=$1 AND tenant_id=$2 AND status='pending'`,[r.id,tenantId]);
    await c.query(`INSERT INTO identity.notification_alert_handover_receipt_events(tenant_id,receipt_id,event_type,event_key,note,metadata)
      VALUES($1,$2,'re_escalated',$3,'Handover was routed to the eligible alternate on-call operator after acknowledgement timeout',jsonb_build_object('newOwnerUserId',$4::text)) ON CONFLICT(tenant_id,event_key) DO NOTHING`,[tenantId,r.id,`handover-receipt:${r.id}:re-escalated`,next.user_id]);
    const ev=await c.query(`INSERT INTO identity.notification_alert_workflow_events(tenant_id,workflow_id,event_type,event_key,note,metadata)
      VALUES($1,$2,'handover',$3,'Re-escalated an unacknowledged handover to the alternate on-call operator',jsonb_build_object('previousOwnerUserId',$4::text,'newOwnerUserId',$5::text,'teamRoleId',$6::text,'scheduleId',$7::text,'operatorSource',$8,'reEscalationCount',$9,'openAlerts',$10::int,'capacity',$11::int,'utilizationPercent',round(($10::numeric/NULLIF($11,0))*100,2),'selectionStrategy','least_loaded_within_capacity'))
      ON CONFLICT(tenant_id,workflow_id,event_key) DO NOTHING RETURNING id`,[tenantId,r.workflow_id,`handover-ack-re-escalation:${r.id}:${next.schedule_id}`,r.to_user_id,next.user_id,r.team_role_id,next.schedule_id,next.source,count+1,next.open_alerts,next.capacity]);
    if (ev.rowCount) {
      const due=await c.query(`SELECT COALESCE(handover_ack_after_minutes,15) AS minutes FROM identity.notification_alert_escalation_policies WHERE tenant_id=$1`,[tenantId]);
      const minutes=Number(due.rows[0]?.minutes??15);
      const receipt=await c.query(`INSERT INTO identity.notification_alert_handover_receipts(tenant_id,workflow_id,handover_event_id,from_user_id,to_user_id,team_role_id,ack_due_at,re_escalation_count)
       VALUES($1,$2,$3,$4,$5,$6,now()+make_interval(mins=>$7),$8) ON CONFLICT(tenant_id,handover_event_id) DO NOTHING RETURNING id`,[tenantId,r.workflow_id,ev.rows[0].id,r.to_user_id,next.user_id,r.team_role_id,minutes,count+1]);
      if(receipt.rowCount) await c.query(`INSERT INTO identity.notification_alert_handover_receipt_events(tenant_id,receipt_id,event_type,event_key,note)
       VALUES($1,$2,'created',$3,'Acknowledgement requested after controlled re-escalation') ON CONFLICT(tenant_id,event_key) DO NOTHING`,[tenantId,receipt.rows[0].id,`handover-receipt:${receipt.rows[0].id}:created`]);
      stats.reEscalated++;
    }
   }
    stats.tenants++;
  }, { telemetry, onAttemptFailure: () => Object.assign(stats, statsBeforeTenant) });
  await telemetry.batchCompleted(tenantId, telemetry.now() - batchStartedAt);
  } catch (error) {
   Object.assign(stats, statsBeforeTenant);
   await telemetry.batchFailed(tenantId, telemetry.now() - batchStartedAt, error);
   throw error;
  }
 }
 process.stdout.write(JSON.stringify({ ...stats, runId: telemetry.runId })+'\n');
 runOutcome = 'succeeded';
} finally { await telemetry.finish({ outcome: runOutcome, stats }); await lifecycle.shutdown(); }
