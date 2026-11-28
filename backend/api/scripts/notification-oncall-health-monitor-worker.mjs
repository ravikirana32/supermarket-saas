import pg from 'pg';
const { Pool } = pg;
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2, ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : undefined });
const workers = ['oncall-handover', 'oncall-handover-ack'];
const delayedSeconds = Math.max(60, Math.min(3600, Number(process.env.ONCALL_WORKER_DELAYED_SECONDS) || 300));
const staleSeconds = Math.max(delayedSeconds + 60, Math.min(86400, Number(process.env.ONCALL_WORKER_STALE_SECONDS) || 900));
const runningStaleSeconds = Math.max(30, Math.min(600, Number(process.env.ONCALL_WORKER_RUNNING_STALE_SECONDS) || 60));
const acknowledgementSlaMinutes = Math.max(5, Math.min(1440, Number(process.env.ONCALL_HEALTH_ACK_SLA_MINUTES) || 15));
try {
  const { rows } = await pool.query(`SELECT worker_name AS "workerName",run_id AS "runId",process_status AS "processStatus",
    heartbeat_at AS "heartbeatAt",GREATEST(0,floor(extract(epoch FROM (now()-heartbeat_at))))::int AS "ageSeconds"
    FROM identity.notification_oncall_worker_heartbeats WHERE worker_name=ANY($1::varchar[])`, [workers]);
  const byWorker = new Map(rows.map(row => [row.workerName, row]));
  const health = workers.map(workerName => {
    const row = byWorker.get(workerName);
    if (!row) return { workerName, status: 'unknown', findingType: 'no_execution', severity: 'warning', ageSeconds: null, runId: null, processStatus: null };
    const age = Number(row.ageSeconds) || 0;
    let status = 'healthy', findingType = null, severity = null;
    if (row.processStatus === 'failed') { status = 'failed'; findingType = 'last_execution_failed'; severity = 'critical'; }
    else if (row.processStatus === 'running' && age > runningStaleSeconds) { status = age > staleSeconds ? 'stale' : 'delayed'; findingType = status === 'stale' ? 'heartbeat_stale' : 'heartbeat_delayed'; severity = status === 'stale' ? 'critical' : 'warning'; }
    else if (row.processStatus !== 'running' && age > staleSeconds) { status = 'stale'; findingType = 'heartbeat_stale'; severity = 'critical'; }
    else if (row.processStatus !== 'running' && age > delayedSeconds) { status = 'delayed'; findingType = 'heartbeat_delayed'; severity = 'warning'; }
    return { workerName, status, findingType, severity, ageSeconds: age, runId: row.runId, processStatus: row.processStatus };
  });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const item of health) {
      if (item.status === 'stale' && item.processStatus === 'running' && item.runId) {
        await client.query(`UPDATE identity.notification_oncall_worker_runs SET status='interrupted',finished_at=now(),
          duration_ms=GREATEST(0,(extract(epoch FROM (now()-started_at))*1000)::bigint),updated_at=now() WHERE id=$1 AND status='running'`, [item.runId]);
        await client.query(`UPDATE identity.notification_oncall_worker_heartbeats SET process_status='interrupted',updated_at=now()
          WHERE worker_name=$1 AND run_id=$2 AND process_status='running'`, [item.workerName,item.runId]);
      }
      if (item.status === 'healthy') {
        const resolved = await client.query(`UPDATE identity.notification_oncall_worker_health_findings SET status='resolved',resolved_at=now(),last_seen_at=now(),updated_at=now()
          WHERE worker_name=$1 AND status IN ('open','acknowledged','escalated') RETURNING id`, [item.workerName]);
        for (const finding of resolved.rows) await client.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events(finding_id,event_type,note,metadata) VALUES($1,'resolved','Worker health returned to healthy',jsonb_build_object('source','health-monitor'))`, [finding.id]);
      } else {
        const policyResult = await client.query(`SELECT enabled,acknowledgement_sla_minutes,primary_user_id,cooldown_minutes,require_oncall_schedule
          FROM identity.notification_oncall_health_escalation_policies WHERE severity=$1`, [item.severity]);
        const policy = policyResult.rows[0] ?? { enabled: true, acknowledgement_sla_minutes: acknowledgementSlaMinutes, primary_user_id: null, cooldown_minutes: 30 };
        const primaryCandidate = policy.primary_user_id ? await client.query(`SELECT u.id FROM identity.users u JOIN platform.platform_roles pr ON pr.user_id=u.id JOIN identity.role_permissions rp ON rp.role_id=pr.role_id JOIN identity.permissions pm ON pm.id=rp.permission_id AND pm.code='platform.notifications.delivery.manage' WHERE u.id=$1 AND u.status='active' AND (NOT $2::boolean OR EXISTS (SELECT 1 FROM identity.notification_oncall_health_responder_schedules s WHERE s.user_id=u.id AND s.enabled=true AND s.starts_at<=now() AND s.ends_at>now())) LIMIT 1`, [policy.primary_user_id, policy.require_oncall_schedule === true]) : { rows: [] };
        const activePrimaryUserId = primaryCandidate.rows[0]?.id ?? null;
        const cooldown = await client.query(`SELECT id FROM identity.notification_oncall_worker_health_findings
          WHERE worker_name=$1 AND status='resolved' AND resolved_at > now()-($2::int * interval '1 minute')
          ORDER BY resolved_at DESC LIMIT 1`, [item.workerName, policy.cooldown_minutes]);
        if (cooldown.rows[0]) {
          await client.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events(finding_id,event_type,note,metadata)
            VALUES($1,'suppressed','Repeated worker health finding suppressed during cooldown',jsonb_build_object('severity',$2,'cooldownMinutes',$3))`,
            [cooldown.rows[0].id,item.severity,policy.cooldown_minutes]);
          continue;
        }
        const upserted = await client.query(`INSERT INTO identity.notification_oncall_worker_health_findings
          (worker_name,finding_type,severity,status,acknowledgement_due_at,incident_owner_user_id,details)
          VALUES($1,$2,$3,'open',now()+($6::int * interval '1 minute'),$7,jsonb_build_object('healthStatus',$4,'ageSeconds',$5))
          ON CONFLICT(worker_name) WHERE status IN ('open','acknowledged','escalated') DO UPDATE SET finding_type=EXCLUDED.finding_type,severity=EXCLUDED.severity,
            last_seen_at=now(),occurrence_count=identity.notification_oncall_worker_health_findings.occurrence_count+1,updated_at=now(),details=EXCLUDED.details
          RETURNING id,(xmax=0) AS inserted`, [item.workerName,item.findingType,item.severity,item.status,item.ageSeconds ?? -1,
          policy.acknowledgement_sla_minutes ?? acknowledgementSlaMinutes,activePrimaryUserId]);
        if (upserted.rows[0]?.inserted) {
          await client.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events(finding_id,event_type,note,metadata)
            VALUES($1,'created','Worker health finding opened',jsonb_build_object('source','health-monitor','acknowledgementSlaMinutes',$2))`,
            [upserted.rows[0].id,policy.acknowledgement_sla_minutes ?? acknowledgementSlaMinutes]);
          if (activePrimaryUserId) await client.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events(finding_id,event_type,note,metadata)
            VALUES($1,'auto_assigned','Automatically assigned to configured primary responder',jsonb_build_object('ownerUserId',$2))`,[upserted.rows[0].id,activePrimaryUserId]);
        }
      }
    }
    await client.query('COMMIT');
  } catch (error) { try { await client.query('ROLLBACK'); } catch {} throw error; }
  finally { client.release(); }
  process.stdout.write(JSON.stringify({ event: 'oncall_worker_health_reconciled', health, thresholds: { delayedSeconds, staleSeconds, runningStaleSeconds, acknowledgementSlaMinutes }, policyDriven: true }) + '\n');
} finally { await pool.end(); }
