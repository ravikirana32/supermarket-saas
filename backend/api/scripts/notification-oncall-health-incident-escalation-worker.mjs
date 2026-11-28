import pg from 'pg';
import { isEscalationLimitReached, orderedEligibleCandidates } from './notification-oncall-escalation-decision.mjs';
const { Pool } = pg;
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2, ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : undefined });
const limit = Math.max(1, Math.min(100, Number(process.env.ONCALL_HEALTH_ESCALATION_BATCH_SIZE) || 25));
try {
  const client = await pool.connect();
  let escalated = 0, uncovered = 0, skipped = 0;
  try {
    await client.query('BEGIN');
    const due = await client.query(`SELECT f.id,f.worker_name,f.severity,f.escalation_count,f.incident_owner_user_id,
        f.attempted_responder_user_ids,f.responder_level,f.acknowledgement_due_at,f.responder_ack_due_at,
        p.max_escalations,p.escalation_interval_minutes,p.primary_user_id,p.backup_user_id,p.escalation_user_ids,p.require_oncall_schedule
      FROM identity.notification_oncall_worker_health_findings f
      JOIN identity.notification_oncall_health_escalation_policies p ON p.severity=f.severity AND p.enabled=true
      WHERE f.status IN ('open','escalated')
        AND COALESCE(f.responder_ack_due_at,f.acknowledgement_due_at) IS NOT NULL
        AND COALESCE(f.responder_ack_due_at,f.acknowledgement_due_at)<=now()
      ORDER BY COALESCE(f.responder_ack_due_at,f.acknowledgement_due_at),f.id
      LIMIT $1 FOR UPDATE OF f SKIP LOCKED`, [limit]);
    for (const finding of due.rows) {
      // Exhausted policies must terminate as explicitly uncovered; filtering these
      // rows out of the claim query would leave an overdue incident silently active.
      if (isEscalationLimitReached(finding.escalation_count, finding.max_escalations)) {
        const exhausted = await client.query(`UPDATE identity.notification_oncall_worker_health_findings
          SET uncovered_at=COALESCE(uncovered_at,now()),responder_ack_due_at=NULL,updated_at=now()
          WHERE id=$1 AND status IN ('open','escalated') AND escalation_count=$2 RETURNING id`,
          [finding.id, finding.escalation_count]);
        if (exhausted.rowCount) {
          await client.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events
            (finding_id,event_type,note,metadata,event_key)
            VALUES($1,'uncovered','Maximum configured escalation count has been reached',
              jsonb_build_object('severity',$2,'maxEscalations',$3,'escalationCount',$4),$5)
            ON CONFLICT(finding_id,event_key) WHERE event_key IS NOT NULL DO NOTHING`,
            [finding.id,finding.severity,finding.max_escalations,finding.escalation_count,`uncovered:max-escalations:${finding.max_escalations}`]);
          uncovered++;
        } else skipped++;
        continue;
      }
      const configured = [finding.backup_user_id,
        ...(Array.isArray(finding.escalation_user_ids) ? finding.escalation_user_ids : []),
        finding.primary_user_id];
      const attempted = new Set((Array.isArray(finding.attempted_responder_user_ids) ? finding.attempted_responder_user_ids : []).map(String));
      const candidates = orderedEligibleCandidates(configured, attempted, finding.incident_owner_user_id);
      let nextOwner = null;
      for (const candidate of candidates) {
        const eligible = await client.query(`SELECT u.id
          FROM identity.users u
          JOIN platform.platform_roles pr ON pr.user_id=u.id
          JOIN identity.role_permissions rp ON rp.role_id=pr.role_id
          JOIN identity.permissions pm ON pm.id=rp.permission_id AND pm.code='platform.notifications.delivery.manage'
          WHERE u.id=$1 AND u.status='active'
            AND (NOT $2::boolean OR EXISTS (SELECT 1 FROM identity.notification_oncall_health_responder_schedules s
              WHERE s.user_id=u.id AND s.enabled=true AND s.starts_at<=now() AND s.ends_at>now()))
          ORDER BY pr.created_at,u.id LIMIT 1 FOR SHARE OF u`, [candidate, finding.require_oncall_schedule === true]);
        if (eligible.rows[0]) { nextOwner = eligible.rows[0].id; break; }
        attempted.add(candidate);
      }
      if (!nextOwner) {
        await client.query(`UPDATE identity.notification_oncall_worker_health_findings
          SET attempted_responder_user_ids=$2::jsonb,uncovered_at=COALESCE(uncovered_at,now()),
            responder_ack_due_at=NULL,updated_at=now()
          WHERE id=$1`, [finding.id, JSON.stringify([...attempted])]);
        await client.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events
          (finding_id,event_type,note,metadata,event_key)
          VALUES($1,'uncovered','No further eligible responder is available',jsonb_build_object('severity',$2,'attemptedResponderUserIds',$3::jsonb),$4)
          ON CONFLICT(finding_id,event_key) WHERE event_key IS NOT NULL DO NOTHING`,
          [finding.id,finding.severity,JSON.stringify([...attempted]),`uncovered:${Number(finding.escalation_count)+1}`]);
        uncovered++;
        continue;
      }
      attempted.add(String(nextOwner));
      const nextLevel = Number(finding.responder_level || 0) + 1;
      const nextCount = Number(finding.escalation_count || 0) + 1;
      const updated = await client.query(`UPDATE identity.notification_oncall_worker_health_findings
        SET status='escalated',incident_owner_user_id=$2,attempted_responder_user_ids=$3::jsonb,
          responder_level=$4,escalation_count=$5,last_escalated_at=now(),
          responder_ack_due_at=now()+($6::int * interval '1 minute'),uncovered_at=NULL,updated_at=now()
        WHERE id=$1 AND status IN ('open','escalated') AND escalation_count=$7 RETURNING id`,
        [finding.id,nextOwner,JSON.stringify([...attempted]),nextLevel,nextCount,Number(finding.escalation_interval_minutes),finding.escalation_count]);
      if (!updated.rowCount) { skipped++; continue; }
      await client.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events
        (finding_id,event_type,note,metadata,event_key)
        VALUES($1,'escalated','Incident advanced to the next eligible configured responder',
          jsonb_build_object('severity',$2,'escalationNumber',$3,'maxEscalations',$4,'ownerUserId',$5,'responderLevel',$6,'acknowledgementDueAt',now()+($7::int * interval '1 minute')),$8)
        ON CONFLICT(finding_id,event_key) WHERE event_key IS NOT NULL DO NOTHING`,
        [finding.id,finding.severity,nextCount,finding.max_escalations,nextOwner,nextLevel,Number(finding.escalation_interval_minutes),`escalation:${nextCount}`]);
      escalated++;
    }
    await client.query('COMMIT');
  } catch (error) { try { await client.query('ROLLBACK'); } catch {} throw error; }
  finally { client.release(); }
  process.stdout.write(JSON.stringify({ event: 'oncall_health_incidents_escalated', escalated, uncovered, skipped, dispatches: 0 }) + '\n');
} finally { await pool.end(); }
