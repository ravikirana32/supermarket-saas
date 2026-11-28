import pg from 'pg';
const { Pool } = pg;
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2, ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : undefined });
const limit = Math.max(1, Math.min(200, Number(process.env.ONCALL_RECOVERY_SLA_BATCH_SIZE) || 50));
try {
  const client = await pool.connect();
  let warnings = 0, breached = 0, reset = 0, skipped = 0;
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(`SELECT f.id,f.severity,f.recovery_owner_user_id,f.recovery_claimed_at,f.uncovered_at,
        f.recovery_sla_basis_at,f.recovery_sla_warning_at,f.recovery_sla_breached_at,
        p.warning_after_minutes,p.stale_after_minutes,
        COALESCE(f.recovery_claimed_at,f.uncovered_at) AS basis_at,
        floor(extract(epoch FROM (now()-COALESCE(f.recovery_claimed_at,f.uncovered_at)))/60)::int AS age_minutes
      FROM identity.notification_oncall_worker_health_findings f
      JOIN identity.notification_oncall_recovery_policies p ON p.severity=f.severity
      WHERE f.status IN ('open','acknowledged','escalated') AND f.uncovered_at IS NOT NULL
        AND f.recovery_completed_at IS NULL
      ORDER BY CASE f.severity WHEN 'critical' THEN 0 ELSE 1 END,COALESCE(f.recovery_claimed_at,f.uncovered_at),f.id
      LIMIT $1 FOR UPDATE OF f SKIP LOCKED`, [limit]);
    for (const row of rows) {
      if (!row.basis_at) { skipped++; continue; }
      const changedBasis = !row.recovery_sla_basis_at || new Date(row.recovery_sla_basis_at).getTime() !== new Date(row.basis_at).getTime();
      if (changedBasis) {
        await client.query(`UPDATE identity.notification_oncall_worker_health_findings
          SET recovery_sla_basis_at=$2,recovery_sla_warning_at=NULL,recovery_sla_breached_at=NULL,
            recovery_breach_reviewed_at=NULL,recovery_breach_reviewed_by=NULL,recovery_breach_review_note=NULL,updated_at=now()
          WHERE id=$1`, [row.id,row.basis_at]);
        reset++;
      }
      const basisKey = new Date(row.basis_at).toISOString().replace(/[-:.TZ]/g,'');
      if (Number(row.age_minutes) >= Number(row.warning_after_minutes) && (!row.recovery_sla_warning_at || changedBasis)) {
        const inserted = await client.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events
          (finding_id,event_type,note,metadata,event_key)
          VALUES($1,'recovery_sla_warning','Recovery ownership has crossed its warning threshold',
            jsonb_build_object('severity',$2,'ageMinutes',$3,'warningAfterMinutes',$4,'staleAfterMinutes',$5),$6)
          ON CONFLICT(finding_id,event_key) WHERE event_key IS NOT NULL DO NOTHING RETURNING id`,
          [row.id,row.severity,row.age_minutes,row.warning_after_minutes,row.stale_after_minutes,`recovery-sla-warning:${basisKey}`]);
        await client.query(`UPDATE identity.notification_oncall_worker_health_findings SET recovery_sla_warning_at=COALESCE(recovery_sla_warning_at,now()),updated_at=now() WHERE id=$1`,[row.id]);
        if (inserted.rowCount) warnings++;
      }
      if (Number(row.age_minutes) >= Number(row.stale_after_minutes) && (!row.recovery_sla_breached_at || changedBasis)) {
        const inserted = await client.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events
          (finding_id,event_type,note,metadata,event_key)
          VALUES($1,'recovery_sla_breached','Recovery work has exceeded its severity-specific stale threshold',
            jsonb_build_object('severity',$2,'ageMinutes',$3,'staleAfterMinutes',$4,'recoveryOwnerUserId',$5),$6)
          ON CONFLICT(finding_id,event_key) WHERE event_key IS NOT NULL DO NOTHING RETURNING id`,
          [row.id,row.severity,row.age_minutes,row.stale_after_minutes,row.recovery_owner_user_id,`recovery-sla-breached:${basisKey}`]);
        await client.query(`UPDATE identity.notification_oncall_worker_health_findings SET recovery_sla_breached_at=COALESCE(recovery_sla_breached_at,now()),updated_at=now() WHERE id=$1`,[row.id]);
        if (inserted.rowCount) breached++;
      }
    }
    await client.query('COMMIT');
  } catch (error) { try { await client.query('ROLLBACK'); } catch {} throw error; }
  finally { client.release(); }
  process.stdout.write(JSON.stringify({event:'oncall_recovery_sla_monitored',warnings,breached,basisResets:reset,skipped,customerNotifications:0})+'\n');
} finally { await pool.end(); }
