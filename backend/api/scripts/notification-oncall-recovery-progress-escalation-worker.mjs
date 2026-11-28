import pg from 'pg';
const { Pool } = pg;
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2, ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : undefined });
const limit = Math.max(1, Math.min(200, Number(process.env.ONCALL_RECOVERY_PROGRESS_ESCALATION_BATCH_SIZE) || 50));
try {
  const client = await pool.connect();
  let escalated = 0, unassigned = 0, exhausted = 0, overdue = 0, skipped = 0;
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(`
      SELECT f.id,f.severity,f.recovery_sla_basis_at,f.recovery_progress_due_at,f.recovery_progress_overdue_at,
        f.recovery_progress_escalation_level,f.recovery_progress_escalation_status,f.recovery_progress_escalation_ack_due_at,
        (f.recovery_progress_escalation_ack_due_at IS NOT NULL AND f.recovery_progress_escalation_ack_due_at<=now()) AS ack_expired,
        p.progress_level_one_after_minutes,p.progress_level_two_after_minutes,p.progress_level_one_ack_sla_minutes,
        p.progress_level_two_ack_sla_minutes,p.level_one_user_id,p.level_two_user_id,p.progress_sla_minutes,p.enabled,
        floor(extract(epoch FROM(now()-f.recovery_progress_overdue_at))/60)::int AS progress_age_minutes
      FROM identity.notification_oncall_worker_health_findings f
      JOIN identity.notification_oncall_recovery_breach_escalation_policies p ON p.severity=f.severity
      WHERE f.recovery_progress_overdue_at IS NOT NULL AND f.recovery_completed_at IS NULL
        AND f.recovery_closure_verified_at IS NULL AND f.status IN ('open','acknowledged','escalated')
        AND f.recovery_progress_escalation_status<>'exhausted' AND p.enabled=true
      ORDER BY CASE f.severity WHEN 'critical' THEN 0 ELSE 1 END,f.recovery_progress_overdue_at,f.id
      LIMIT $1 FOR UPDATE OF f SKIP LOCKED`,[limit]);
    for (const row of rows) {
      const level=Number(row.recovery_progress_escalation_level), status=row.recovery_progress_escalation_status;
      const basis=new Date(row.recovery_progress_overdue_at).toISOString().replace(/[-:.TZ]/g,'');
      const ackExpired=Boolean(row.ack_expired) && ['pending','unassigned'].includes(status);
      let next=0;
      if(level===0 && Number(row.progress_age_minutes)>=Number(row.progress_level_one_after_minutes)) next=1;
      else if(level===1 && (status==='rejected'||ackExpired||Number(row.progress_age_minutes)>=Number(row.progress_level_two_after_minutes))) next=2;
      else if(level===2 && (status==='rejected'||ackExpired)) {
        await client.query(`UPDATE identity.notification_oncall_worker_health_findings SET recovery_progress_escalation_status='exhausted',recovery_progress_escalation_exhausted_at=COALESCE(recovery_progress_escalation_exhausted_at,now()),recovery_progress_escalation_ack_due_at=NULL,updated_at=now() WHERE id=$1`,[row.id]);
        await client.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events(finding_id,event_type,note,metadata,event_key) VALUES($1,'recovery_progress_escalation_exhausted','Both progress escalation levels are exhausted; operator recovery is required',jsonb_build_object('level',2,'severity',$2,'reason',$3),$4) ON CONFLICT(finding_id,event_key) WHERE event_key IS NOT NULL DO NOTHING`,[row.id,row.severity,ackExpired?'acknowledgement_timeout':'rejected',`recovery-progress-exhausted:${basis}:L2`]);
        exhausted++; if(ackExpired) overdue++; continue;
      }
      if(!next){skipped++;continue;}
      if(ackExpired){await client.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events(finding_id,event_type,note,metadata,event_key) VALUES($1,'recovery_progress_escalation_ack_overdue','Progress escalation owner did not acknowledge before the configured deadline',jsonb_build_object('level',$2,'severity',$3),$4) ON CONFLICT(finding_id,event_key) WHERE event_key IS NOT NULL DO NOTHING`,[row.id,level,row.severity,`recovery-progress-ack-overdue:${basis}:L${level}`]);overdue++;}
      const owner=next===1?row.level_one_user_id:row.level_two_user_id;
      const eligible=owner?await client.query(`SELECT u.id FROM identity.users u JOIN platform.platform_roles pr ON pr.user_id=u.id JOIN identity.role_permissions rp ON rp.role_id=pr.role_id JOIN identity.permissions pm ON pm.id=rp.permission_id AND pm.code='platform.notifications.delivery.manage' WHERE u.id=$1 AND u.status='active' LIMIT 1`,[owner]):{rows:[]};
      if(!eligible.rows.length){
        const ackSla=Number(next===1?row.progress_level_one_ack_sla_minutes:row.progress_level_two_ack_sla_minutes);
        if(next===2){await client.query(`UPDATE identity.notification_oncall_worker_health_findings SET recovery_progress_escalation_level=2,recovery_progress_escalation_owner_user_id=NULL,recovery_progress_escalation_status='exhausted',recovery_progress_escalation_exhausted_at=now(),recovery_progress_escalation_ack_due_at=NULL,recovery_progress_escalated_at=now(),updated_at=now() WHERE id=$1`,[row.id]);await client.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events(finding_id,event_type,note,metadata,event_key) VALUES($1,'recovery_progress_escalation_unassigned','No active authorized level-two progress escalation owner is configured',jsonb_build_object('level',2,'severity',$2),$3) ON CONFLICT(finding_id,event_key) WHERE event_key IS NOT NULL DO NOTHING`,[row.id,row.severity,`recovery-progress-unassigned:${basis}:L2`]);exhausted++;}
        else{await client.query(`UPDATE identity.notification_oncall_worker_health_findings SET recovery_progress_escalation_level=1,recovery_progress_escalation_owner_user_id=NULL,recovery_progress_escalation_status='unassigned',recovery_progress_escalation_ack_due_at=now()+($2*interval '1 minute'),recovery_progress_escalated_at=now(),updated_at=now() WHERE id=$1`,[row.id,ackSla]);await client.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events(finding_id,event_type,note,metadata,event_key) VALUES($1,'recovery_progress_escalation_unassigned','No active authorized level-one progress escalation owner is configured',jsonb_build_object('level',1,'severity',$2),$3) ON CONFLICT(finding_id,event_key) WHERE event_key IS NOT NULL DO NOTHING`,[row.id,row.severity,`recovery-progress-unassigned:${basis}:L1`]);unassigned++;}
        continue;
      }
      const ackSla=Number(next===1?row.progress_level_one_ack_sla_minutes:row.progress_level_two_ack_sla_minutes);
      const inserted=await client.query(`INSERT INTO identity.notification_oncall_worker_health_incident_events(finding_id,event_type,note,metadata,event_key) VALUES($1,'recovery_progress_escalated','Stalled recovery progress escalated to configured platform operator',jsonb_build_object('level',$2,'severity',$3,'ownerUserId',$4,'ackSlaMinutes',$5),$6) ON CONFLICT(finding_id,event_key) WHERE event_key IS NOT NULL DO NOTHING RETURNING id`,[row.id,next,row.severity,owner,ackSla,`recovery-progress-escalated:${basis}:L${next}`]);
      await client.query(`UPDATE identity.notification_oncall_worker_health_findings SET recovery_progress_escalation_level=$2,recovery_progress_escalation_owner_user_id=$3,recovery_progress_escalation_status='pending',recovery_progress_escalation_ack_due_at=now()+($4*interval '1 minute'),recovery_progress_escalated_at=now(),recovery_progress_escalation_acknowledged_at=NULL,recovery_progress_escalation_note=NULL,updated_at=now() WHERE id=$1`,[row.id,next,owner,ackSla]);if(inserted.rowCount)escalated++;
    }
    await client.query('COMMIT');
  } catch(error){try{await client.query('ROLLBACK')}catch{}throw error;} finally{client.release();}
  process.stdout.write(JSON.stringify({event:'oncall_recovery_progress_escalation',escalated,unassigned,exhausted,acknowledgementOverdue:overdue,skipped,customerNotifications:0})+'\n');
} finally {await pool.end();}
