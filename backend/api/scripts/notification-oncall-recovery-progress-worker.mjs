import pg from 'pg';
const { Pool } = pg;
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2, ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : undefined });
const limit = Math.max(1, Math.min(200, Number(process.env.ONCALL_RECOVERY_PROGRESS_BATCH_SIZE) || 50));
try {
  const client = await pool.connect();
  let overdue = 0, skipped = 0;
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(`
      SELECT f.id,f.recovery_sla_basis_at,f.recovery_breach_escalation_level,
        f.recovery_progress_due_at,f.recovery_progress_overdue_at,f.severity
      FROM identity.notification_oncall_worker_health_findings f
      WHERE f.recovery_breach_escalation_status='acknowledged'
        AND f.recovery_completed_at IS NULL AND f.recovery_closure_verified_at IS NULL
        AND f.recovery_progress_due_at IS NOT NULL AND f.recovery_progress_due_at<=now()
        AND f.recovery_progress_overdue_at IS DISTINCT FROM f.recovery_progress_due_at
      ORDER BY CASE f.severity WHEN 'critical' THEN 0 ELSE 1 END,f.recovery_progress_due_at,f.id
      LIMIT $1 FOR UPDATE OF f SKIP LOCKED`, [limit]);
    for (const row of rows) {
      const dueKey = new Date(row.recovery_progress_due_at).toISOString().replace(/[-:.TZ]/g, '');
      const basis = new Date(row.recovery_sla_basis_at ?? row.recovery_progress_due_at).toISOString().replace(/[-:.TZ]/g, '');
      const eventKey = `recovery-progress-overdue:${basis}:L${row.recovery_breach_escalation_level}:${dueKey}`;
      const inserted = await client.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events
        (finding_id,event_type,note,metadata,event_key)
        VALUES($1,'recovery_progress_overdue','Acknowledged escalation has not recorded remediation progress before its configured deadline',
          jsonb_build_object('level',$2,'severity',$3,'progressDueAt',$4),$5)
        ON CONFLICT(finding_id,event_key) WHERE event_key IS NOT NULL DO NOTHING RETURNING id`,
        [row.id,row.recovery_breach_escalation_level,row.severity,row.recovery_progress_due_at,eventKey]);
      await client.query(`UPDATE identity.notification_oncall_worker_health_findings
        SET recovery_progress_overdue_at=recovery_progress_due_at,updated_at=now() WHERE id=$1`,[row.id]);
      if (inserted.rowCount) overdue++; else skipped++;
    }
    await client.query('COMMIT');
  } catch (error) { try { await client.query('ROLLBACK'); } catch {} throw error; }
  finally { client.release(); }
  process.stdout.write(JSON.stringify({event:'oncall_recovery_progress_monitor',overdue,skipped,customerNotifications:0})+'\n');
} finally { await pool.end(); }
