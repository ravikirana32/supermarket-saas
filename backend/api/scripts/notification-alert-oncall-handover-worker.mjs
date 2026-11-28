import pg from 'pg';
import { withTenantWorkerTransaction } from './notification-oncall-worker-retry.mjs';
import { createOnCallWorkerLifecycle } from './notification-oncall-worker-lifecycle.mjs';
import { createOnCallWorkerTelemetry } from './notification-oncall-worker-observability.mjs';
const { Pool } = pg;
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 3, ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : undefined });
const lifecycle = createOnCallWorkerLifecycle(pool, { workerName: 'oncall-handover' });
const telemetry = createOnCallWorkerTelemetry({ workerName: 'oncall-handover', pool });
await telemetry.start();
let runOutcome = 'failed';
const stats = { tenants: 0, scanned: 0, handedOver: 0, uncovered: 0, capacityBlocked: 0, preservedManual: 0, skippedResolved: 0 };
try {
  const { rows: tenants } = await pool.query(`SELECT tenant_id FROM identity.notification_alert_oncall_schedules WHERE ends_at<=now() UNION SELECT tenant_id FROM identity.notification_alert_workflows WHERE status<>'resolved'`);
  for (const { tenant_id: tenantId } of tenants) {
    if (lifecycle.shouldStop()) break;
    const statsBeforeTenant = { ...stats };
    await telemetry.batchStarted(tenantId);
    const batchStartedAt = telemetry.now();
    try {
    await withTenantWorkerTransaction(pool, tenantId, async c => {
      await c.query("SELECT set_config('app.tenant_id',$1,true)", [tenantId]);
      const { rows: candidates } = await c.query(`
        SELECT w.id AS workflow_id,w.status,w.owner_user_id,w.assignment_role_id,w.assigned_by_user_id,
               s.id AS expired_schedule_id,s.team_role_id,s.primary_user_id,s.backup_user_id,s.ends_at
        FROM identity.notification_alert_workflows w
        JOIN identity.notification_alert_oncall_schedules s ON s.tenant_id=w.tenant_id
        WHERE w.tenant_id=$1 AND s.tenant_id=$1 AND s.ends_at<=now()
          AND w.status<>'resolved'
          AND ((w.owner_user_id IN (s.primary_user_id,s.backup_user_id) AND w.assigned_by_user_id IS NULL)
            OR (w.owner_user_id IS NULL AND w.assignment_role_id=s.team_role_id))
        ORDER BY s.ends_at DESC,w.id LIMIT 500 FOR UPDATE OF w,s SKIP LOCKED`, [tenantId]);
      const processedWorkflows = new Set();
      for (const item of candidates) {
        if (processedWorkflows.has(item.workflow_id)) continue;
        processedWorkflows.add(item.workflow_id);
        stats.scanned++;
        if (item.status === 'resolved') { stats.skippedResolved++; continue; }
        // A non-null assigned_by_user_id denotes an explicit operator assignment and is never overwritten.
        if (item.assigned_by_user_id) { stats.preservedManual++; continue; }
        // Serialize capacity snapshots for this tenant/team. Row locks protect the
        // selected operator row, while this transaction-scoped lock also protects
        // the aggregate workload count from concurrent assignments to other alerts.
        await c.query(`SELECT pg_advisory_xact_lock(hashtextextended('notification-oncall-capacity:' || $1::text || ':' || $2::text, 0))`, [tenantId, item.team_role_id]);
        const { rows: next } = await c.query(`
          SELECT n.id AS schedule_id,n.team_role_id,candidate.user_id,candidate.source,
                 COALESCE(load.open_alerts,0)::int AS open_alerts,COALESCE(policy.max_open_alerts,5)::int AS capacity
          FROM identity.notification_alert_oncall_schedules n
          CROSS JOIN LATERAL (VALUES (n.primary_user_id,'primary'::text,1),(n.backup_user_id,'backup'::text,2)) candidate(user_id,source,priority)
          JOIN identity.users u ON u.id=candidate.user_id AND u.status='active'
          JOIN identity.user_roles ur ON ur.user_id=u.id AND ur.role_id=n.team_role_id
          JOIN identity.role_permissions rp ON rp.role_id=ur.role_id
          JOIN identity.permissions p ON p.id=rp.permission_id AND p.code='platform.notifications.delivery.manage'
          LEFT JOIN identity.notification_alert_oncall_capacity_policies policy ON policy.tenant_id=n.tenant_id AND policy.team_role_id=n.team_role_id AND policy.enabled=true
          LEFT JOIN LATERAL (SELECT count(*)::int AS open_alerts FROM identity.notification_alert_workflows ow
            WHERE ow.tenant_id=n.tenant_id AND ow.owner_user_id=u.id AND ow.status<>'resolved') load ON true
          WHERE n.tenant_id=$1 AND n.team_role_id=$2 AND n.enabled=true
            AND n.starts_at>=$3 AND n.starts_at<=now() AND n.ends_at>now() AND candidate.user_id IS NOT NULL
            AND COALESCE(load.open_alerts,0)<COALESCE(policy.max_open_alerts,5)
          ORDER BY (COALESCE(load.open_alerts,0)::numeric/COALESCE(policy.max_open_alerts,5)),COALESCE(load.open_alerts,0),n.starts_at,n.created_at DESC,candidate.priority,candidate.user_id LIMIT 1 FOR UPDATE OF n,u SKIP LOCKED`, [tenantId,item.team_role_id,item.ends_at]);
        const target = next[0];
        if (!target) {
          stats.capacityBlocked++;
          const eventKey = `auto-oncall-uncovered:${item.workflow_id}:${item.expired_schedule_id}`;
          const event = await c.query(`INSERT INTO identity.notification_alert_workflow_events(tenant_id,workflow_id,event_type,event_key,note,metadata)
            VALUES($1,$2,'handover_uncovered',$3,'No eligible next-shift on-call operator had available configured capacity when the prior shift expired',
              jsonb_build_object('expiredScheduleId',$4::text,'teamRoleId',$5::text,'previousOwnerUserId',$6::text,'reason','capacity_or_eligibility_unavailable'))
            ON CONFLICT(tenant_id,workflow_id,event_key) DO NOTHING RETURNING id`, [tenantId,item.workflow_id,eventKey,item.expired_schedule_id,item.team_role_id,item.owner_user_id]);
          if (event.rowCount) stats.uncovered++;
          continue;
        }
        // Recheck target schedule is still enabled and lock it before changing ownership.
        const locked = await c.query(`SELECT id FROM identity.notification_alert_oncall_schedules WHERE id=$1 AND tenant_id=$2 AND enabled=true AND starts_at<=now() AND ends_at>now() FOR SHARE`, [target.schedule_id,tenantId]);
        if (!locked.rowCount) continue;
        const eventKey = `auto-oncall-handover:${item.workflow_id}:${item.expired_schedule_id}:${target.schedule_id}`;
        const prior = await c.query(`SELECT id FROM identity.notification_alert_workflow_events WHERE tenant_id=$1 AND workflow_id=$2 AND event_key=$3`, [tenantId,item.workflow_id,eventKey]);
        if (prior.rowCount) continue;
        const updated = await c.query(`UPDATE identity.notification_alert_workflows
          SET owner_user_id=$2,assignment_role_id=$3,assigned_at=now(),updated_at=now()
          WHERE id=$1 AND tenant_id=$4 AND status<>'resolved' AND assigned_by_user_id IS NULL
            AND ((owner_user_id IN ($5,$6)) OR (owner_user_id IS NULL AND assignment_role_id=$3))
          RETURNING id`, [item.workflow_id,target.user_id,target.team_role_id,tenantId,item.primary_user_id,item.backup_user_id]);
        if (!updated.rowCount) continue;
        await c.query(`INSERT INTO identity.notification_alert_workflow_events(tenant_id,workflow_id,event_type,event_key,note,metadata)
          VALUES($1,$2,'handover',$3,'Automatically handed over at shift expiry to the next eligible on-call operator',
            jsonb_build_object('automatic',true,'expiredScheduleId',$4::text,'nextScheduleId',$5::text,
              'previousOwnerUserId',$6::text,'newOwnerUserId',$7::text,'operatorSource',$8,'teamRoleId',$9::text,'openAlerts',$10::int,'capacity',$11::int,'utilizationPercent',round(($10::numeric/NULLIF($11,0))*100,2),'selectionStrategy','least_loaded_within_capacity'))
          ON CONFLICT(tenant_id,workflow_id,event_key) DO NOTHING`, [tenantId,item.workflow_id,eventKey,item.expired_schedule_id,target.schedule_id,item.owner_user_id,target.user_id,target.source,target.team_role_id,target.open_alerts,target.capacity]);
        stats.handedOver++;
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
