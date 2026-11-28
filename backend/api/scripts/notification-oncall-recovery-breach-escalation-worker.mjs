import pg from 'pg';
const { Pool } = pg;
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2, ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : undefined });
const limit = Math.max(1, Math.min(200, Number(process.env.ONCALL_RECOVERY_BREACH_ESCALATION_BATCH_SIZE) || 50));
try {
  const client = await pool.connect();
  let escalated = 0, unassigned = 0, exhausted = 0, overdue = 0, skipped = 0;
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(`
      SELECT f.id,f.severity,f.recovery_sla_basis_at,f.recovery_sla_breached_at,
        f.recovery_breach_escalation_level,f.recovery_breach_escalation_status,
        f.recovery_breach_escalation_owner_user_id,f.recovery_breach_escalation_ack_due_at,
        (f.recovery_breach_escalation_ack_due_at IS NOT NULL AND f.recovery_breach_escalation_ack_due_at <= now()) AS ack_deadline_passed,
        floor(extract(epoch FROM (now()-f.recovery_sla_breached_at))/60)::int AS breach_age_minutes,
        p.level_one_after_minutes,p.level_two_after_minutes,
        p.level_one_ack_sla_minutes,p.level_two_ack_sla_minutes,
        p.level_one_user_id,p.level_two_user_id,p.enabled
      FROM identity.notification_oncall_worker_health_findings f
      JOIN identity.notification_oncall_recovery_breach_escalation_policies p ON p.severity=f.severity
      WHERE f.recovery_sla_breached_at IS NOT NULL AND f.recovery_completed_at IS NULL
        AND f.status IN ('open','acknowledged','escalated') AND p.enabled=true
        AND f.recovery_breach_escalation_status <> 'exhausted'
        AND (f.recovery_breach_escalation_level < 2
          OR f.recovery_breach_escalation_status='rejected'
          OR (f.recovery_breach_escalation_status IN ('pending','unassigned') AND f.recovery_breach_escalation_ack_due_at <= now()))
      ORDER BY CASE f.severity WHEN 'critical' THEN 0 ELSE 1 END,f.recovery_sla_breached_at,f.id
      LIMIT $1 FOR UPDATE OF f SKIP LOCKED`, [limit]);

    for (const row of rows) {
      const level = Number(row.recovery_breach_escalation_level);
      const status = row.recovery_breach_escalation_status;
      const basis = new Date(row.recovery_sla_basis_at ?? row.recovery_sla_breached_at).toISOString().replace(/[-:.TZ]/g, '');
      const ackExpired = Boolean(row.ack_deadline_passed) && ['pending', 'unassigned'].includes(status);
      let next = 0;
      if (level === 0 && Number(row.breach_age_minutes) >= Number(row.level_one_after_minutes)) next = 1;
      else if (level === 1 && (status === 'rejected' || ackExpired || Number(row.breach_age_minutes) >= Number(row.level_two_after_minutes))) next = 2;
      else if (level === 2 && (status === 'rejected' || ackExpired)) {
        await client.query(`UPDATE identity.notification_oncall_worker_health_findings
          SET recovery_breach_escalation_status='exhausted',recovery_breach_escalation_exhausted_at=COALESCE(recovery_breach_escalation_exhausted_at,now()),
              recovery_breach_escalation_ack_due_at=NULL,updated_at=now() WHERE id=$1`, [row.id]);
        if (ackExpired) await client.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events
          (finding_id,event_type,note,metadata,event_key)
          VALUES($1,'recovery_breach_escalation_ack_overdue','Level two escalation owner did not acknowledge before the configured deadline',jsonb_build_object('level',2,'severity',$2),$3)
          ON CONFLICT(finding_id,event_key) WHERE event_key IS NOT NULL DO NOTHING`,
          [row.id, row.severity, `recovery-breach-ack-overdue:${basis}:L2`]);
        await client.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events
          (finding_id,event_type,note,metadata,event_key)
          VALUES($1,'recovery_breach_escalation_exhausted',$2,jsonb_build_object('level',2,'severity',$3,'reason',$4),$5)
          ON CONFLICT(finding_id,event_key) WHERE event_key IS NOT NULL DO NOTHING`,
          [row.id, ackExpired ? 'All escalation levels are exhausted after an acknowledgement timeout' : 'Level two escalation was rejected; all configured escalation levels are exhausted', row.severity, ackExpired ? 'acknowledgement_timeout' : 'rejected', `recovery-breach-exhausted:${basis}:L2`]);
        exhausted++; if (ackExpired) overdue++; continue;
      }
      if (!next) { skipped++; continue; }
      if (ackExpired && level > 0) {
        await client.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events
          (finding_id,event_type,note,metadata,event_key)
          VALUES($1,'recovery_breach_escalation_ack_overdue','Escalation owner did not acknowledge before the configured deadline',jsonb_build_object('level',$2,'severity',$3),$4)
          ON CONFLICT(finding_id,event_key) WHERE event_key IS NOT NULL DO NOTHING`,
          [row.id, level, row.severity, `recovery-breach-ack-overdue:${basis}:L${level}`]);
      }

      const userId = next === 1 ? row.level_one_user_id : row.level_two_user_id;
      const eligible = userId ? await client.query(`SELECT u.id FROM identity.users u
        JOIN platform.platform_roles pr ON pr.user_id=u.id
        JOIN identity.role_permissions rp ON rp.role_id=pr.role_id
        JOIN identity.permissions pm ON pm.id=rp.permission_id AND pm.code='platform.notifications.delivery.manage'
        WHERE u.id=$1 AND u.status='active' LIMIT 1`, [userId]) : { rows: [] };

      if (!eligible.rows.length) {
        if (next === 2) {
          await client.query(`UPDATE identity.notification_oncall_worker_health_findings
            SET recovery_breach_escalation_level=2,recovery_breach_escalation_owner_user_id=NULL,
                recovery_breach_escalation_status='exhausted',recovery_breach_escalation_exhausted_at=now(),
                recovery_breach_escalation_ack_due_at=NULL,recovery_breach_escalated_at=now(),updated_at=now() WHERE id=$1`, [row.id]);
          await client.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events
            (finding_id,event_type,note,metadata,event_key) VALUES($1,'recovery_breach_escalation_unassigned',
            'No active authorized level-two escalation owner is configured',jsonb_build_object('level',2,'severity',$2),$3)
            ON CONFLICT(finding_id,event_key) WHERE event_key IS NOT NULL DO NOTHING`, [row.id, row.severity, `recovery-breach-unassigned:${basis}:L2`]);
          await client.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events
            (finding_id,event_type,note,metadata,event_key) VALUES($1,'recovery_breach_escalation_exhausted',
            'Escalation exhausted because no eligible level-two owner exists',jsonb_build_object('level',2,'severity',$2),$3)
            ON CONFLICT(finding_id,event_key) WHERE event_key IS NOT NULL DO NOTHING`, [row.id, row.severity, `recovery-breach-recovery-exhausted:${basis}:L2`]);
          exhausted++;
        } else {
          const ackSla = Number(row.level_one_ack_sla_minutes);
          await client.query(`UPDATE identity.notification_oncall_worker_health_findings
            SET recovery_breach_escalation_level=1,recovery_breach_escalation_owner_user_id=NULL,
                recovery_breach_escalation_status='unassigned',recovery_breach_escalation_ack_due_at=now()+($2 * interval '1 minute'),
                recovery_breach_escalated_at=now(),updated_at=now() WHERE id=$1`, [row.id, ackSla]);
          await client.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events
            (finding_id,event_type,note,metadata,event_key) VALUES($1,'recovery_breach_escalation_unassigned',
            'No active authorized level-one escalation owner is configured',jsonb_build_object('level',1,'severity',$2),$3)
            ON CONFLICT(finding_id,event_key) WHERE event_key IS NOT NULL DO NOTHING`, [row.id, row.severity, `recovery-breach-unassigned:${basis}:L1`]);
          unassigned++;
        }
        continue;
      }

      const ackSla = Number(next === 1 ? row.level_one_ack_sla_minutes : row.level_two_ack_sla_minutes);
      const eventKey = `recovery-breach-escalated:${basis}:L${next}`;
      const inserted = await client.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events
        (finding_id,event_type,note,metadata,event_key)
        VALUES($1,'recovery_breach_escalated','Recovery SLA breach escalated to configured platform operator',
          jsonb_build_object('level',$2,'severity',$3,'ownerUserId',$4,'ackSlaMinutes',$5),$6)
        ON CONFLICT(finding_id,event_key) WHERE event_key IS NOT NULL DO NOTHING RETURNING id`,
        [row.id, next, row.severity, userId, ackSla, eventKey]);
      await client.query(`UPDATE identity.notification_oncall_worker_health_findings
        SET recovery_breach_escalation_level=$2,recovery_breach_escalation_owner_user_id=$3,
            recovery_breach_escalation_status='pending',recovery_breach_escalated_at=now(),
            recovery_breach_escalation_ack_due_at=now()+($4 * interval '1 minute'),
            recovery_breach_escalation_acknowledged_at=NULL,recovery_breach_escalation_note=NULL,
            recovery_breach_escalation_exhausted_at=NULL,updated_at=now() WHERE id=$1`, [row.id, next, userId, ackSla]);
      if (inserted.rowCount) escalated++;
      if (ackExpired) overdue++;
    }
    await client.query('COMMIT');
  } catch (error) { try { await client.query('ROLLBACK'); } catch {} throw error; }
  finally { client.release(); }
  process.stdout.write(JSON.stringify({ event: 'oncall_recovery_breach_escalation_sla', escalated, unassigned, exhausted, acknowledgementOverdue: overdue, skipped, customerNotifications:0 }) + '\n');
} finally { await pool.end(); }
