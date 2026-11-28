import pg from 'pg';
import { randomUUID } from 'node:crypto';
const { Pool } = pg;
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2, ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : undefined });
const stats = { tenants: 0, opened: 0, refreshed: 0, resolved: 0, findings: 0 };
try {
  const { rows: tenantRows } = await pool.query(`SELECT tenant_id FROM identity.notification_alert_oncall_schedules UNION SELECT tenant_id FROM identity.notification_alert_workflows`);
  for (const { tenant_id: tenantId } of tenantRows) {
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      await c.query("SELECT set_config('app.tenant_id',$1,true)", [tenantId]);
      const desired = [];
      const add = (type, severity, key, title, details, ids = {}) => desired.push({ type, severity, key, title, details, ...ids });
      const { rows: upcoming } = await c.query(`SELECT s.id,s.team_role_id,s.ends_at,s.timezone,r.code AS role_code
        FROM identity.notification_alert_oncall_schedules s JOIN identity.roles r ON r.id=s.team_role_id
        WHERE s.tenant_id=$1 AND s.enabled=true AND s.ends_at>now() AND s.ends_at<=now()+interval '24 hours'
        AND NOT EXISTS (SELECT 1 FROM identity.notification_alert_oncall_schedules n WHERE n.tenant_id=s.tenant_id AND n.enabled=true AND n.team_role_id=s.team_role_id AND n.starts_at<=s.ends_at+interval '5 minutes' AND n.ends_at>s.ends_at)
        ORDER BY s.ends_at`, [tenantId]);
      for (const s of upcoming) add('upcoming_gap','warning',`upcoming-gap:${s.id}`,`On-call coverage gap after ${s.role_code}`,{endsAt:s.ends_at,timezone:s.timezone,teamRoleId:s.team_role_id},{schedule_id:s.id});
      const { rows: uncovered } = await c.query(`SELECT w.id,w.status,a.severity,a.alert_key FROM identity.notification_alert_workflows w
        JOIN identity.notification_sla_alert_events a ON a.id=w.alert_event_id AND a.tenant_id=w.tenant_id
        WHERE w.tenant_id=$1 AND w.status<>'resolved' AND w.owner_user_id IS NULL
        AND NOT EXISTS (SELECT 1 FROM identity.notification_alert_oncall_schedules s
          CROSS JOIN LATERAL (VALUES(s.primary_user_id),(s.backup_user_id)) v(user_id)
          JOIN identity.users u ON u.id=v.user_id AND u.status='active'
          JOIN identity.user_roles ur ON ur.user_id=u.id AND ur.role_id=s.team_role_id
          JOIN identity.role_permissions rp ON rp.role_id=ur.role_id JOIN identity.permissions p ON p.id=rp.permission_id AND p.code='platform.notifications.delivery.manage'
          WHERE s.tenant_id=w.tenant_id AND s.enabled=true AND s.starts_at<=now() AND s.ends_at>now() AND v.user_id IS NOT NULL)
        ORDER BY w.created_at LIMIT 500`, [tenantId]);
      for (const w of uncovered) add('uncovered_alert','critical',`uncovered-alert:${w.id}`,`Unassigned ${w.severity} notification alert`,{alertKey:w.alert_key,status:w.status},{workflow_id:w.id});
      const { rows: expiredOwners } = await c.query(`SELECT DISTINCT w.id,w.owner_user_id,s.id AS schedule_id,s.ends_at,u.email
        FROM identity.notification_alert_workflows w JOIN identity.notification_alert_oncall_schedules s ON s.tenant_id=w.tenant_id AND w.owner_user_id IN (s.primary_user_id,s.backup_user_id)
        LEFT JOIN identity.users u ON u.id=w.owner_user_id
        WHERE w.tenant_id=$1 AND w.status<>'resolved' AND s.enabled=true AND s.ends_at<=now()
        AND NOT EXISTS (SELECT 1 FROM identity.notification_alert_oncall_schedules n WHERE n.tenant_id=w.tenant_id AND n.team_role_id=s.team_role_id AND n.enabled=true AND n.starts_at<=now() AND n.ends_at>now() AND w.owner_user_id IN (n.primary_user_id,n.backup_user_id))
        ORDER BY w.id LIMIT 500`, [tenantId]);
      for (const w of expiredOwners) add('owner_after_shift','warning',`owner-after-shift:${w.id}:${w.schedule_id}`,`Alert owner shift has expired`,{ownerEmail:w.email,shiftEndedAt:w.ends_at},{workflow_id:w.id,schedule_id:w.schedule_id,operator_user_id:w.owner_user_id});
      const { rows: overlaps } = await c.query(`SELECT a.id AS first_id,b.id AS second_id,CASE WHEN a.primary_user_id=b.primary_user_id OR a.primary_user_id=b.backup_user_id THEN a.primary_user_id ELSE a.backup_user_id END AS operator_id
        FROM identity.notification_alert_oncall_schedules a JOIN identity.notification_alert_oncall_schedules b ON a.tenant_id=b.tenant_id AND a.id<b.id
        WHERE a.tenant_id=$1 AND a.enabled=true AND b.enabled=true AND a.starts_at<b.ends_at AND a.ends_at>b.starts_at
        AND (a.primary_user_id IN (b.primary_user_id,b.backup_user_id) OR a.backup_user_id IN (b.primary_user_id,b.backup_user_id)) LIMIT 200`, [tenantId]);
      for (const x of overlaps) add('operator_overlap','critical',`operator-overlap:${x.first_id}:${x.second_id}`,`Operator has overlapping on-call shifts`,{firstScheduleId:x.first_id,secondScheduleId:x.second_id},{schedule_id:x.first_id,operator_user_id:x.operator_id});
      const activeKeys = new Set(desired.map(x => x.key));
      for (const f of desired) {
        const prior = await c.query(`SELECT id,status,last_detected_at FROM identity.notification_alert_oncall_coverage_findings WHERE tenant_id=$1 AND finding_key=$2 FOR UPDATE`,[tenantId,f.key]);
        const wasOpen = prior.rows[0]?.status === 'open';
        const { rows } = await c.query(`INSERT INTO identity.notification_alert_oncall_coverage_findings(tenant_id,finding_key,finding_type,severity,status,schedule_id,workflow_id,operator_user_id,title,details,first_detected_at,last_detected_at,resolved_at,updated_at)
          VALUES($1,$2,$3,$4,'open',$5,$6,$7,$8,$9::jsonb,now(),now(),NULL,now())
          ON CONFLICT(tenant_id,finding_key) DO UPDATE SET severity=EXCLUDED.severity,status='open',schedule_id=EXCLUDED.schedule_id,workflow_id=EXCLUDED.workflow_id,operator_user_id=EXCLUDED.operator_user_id,title=EXCLUDED.title,details=EXCLUDED.details,last_detected_at=now(),resolved_at=NULL,updated_at=now()
          RETURNING id,(xmax=0) AS inserted`,[tenantId,f.key,f.type,f.severity,f.schedule_id??null,f.workflow_id??null,f.operator_user_id??null,f.title,JSON.stringify(f.details)]);
        const eventType = !wasOpen && (prior.rows[0] || rows[0].inserted) ? 'opened' : 'refreshed';
        const refreshDue = !wasOpen || !prior.rows[0]?.last_detected_at || Date.now()-new Date(prior.rows[0].last_detected_at).getTime()>=60*60*1000;
        if (refreshDue) {
          await c.query(`INSERT INTO identity.notification_alert_oncall_coverage_events(tenant_id,finding_id,event_type,event_key,metadata) VALUES($1,$2,$3,$4,$5::jsonb)`,[tenantId,rows[0].id,eventType,`coverage:${rows[0].id}:${eventType}:${randomUUID()}`,JSON.stringify(f.details)]);
          stats[eventType]++;
        }
        stats.findings++;
      }
      const { rows: stale } = await c.query(`SELECT id,finding_key FROM identity.notification_alert_oncall_coverage_findings WHERE tenant_id=$1 AND status='open'`,[tenantId]);
      for (const f of stale) if (!activeKeys.has(f.finding_key)) {
        const closed = await c.query(`UPDATE identity.notification_alert_oncall_coverage_findings SET status='resolved',resolved_at=now(),updated_at=now() WHERE id=$1 AND tenant_id=$2 AND status='open' RETURNING id`,[f.id,tenantId]);
        if (closed.rowCount) { await c.query(`INSERT INTO identity.notification_alert_oncall_coverage_events(tenant_id,finding_id,event_type,event_key,metadata) VALUES($1,$2,'resolved',$3,'{}'::jsonb)`,[tenantId,f.id,`coverage:${f.id}:resolved:${randomUUID()}`]); stats.resolved++; }
      }
      await c.query('COMMIT'); stats.tenants++;
    } catch (error) { await c.query('ROLLBACK'); throw error; }
    finally { c.release(); }
  }
  process.stdout.write(JSON.stringify(stats)+'\n');
} finally { await pool.end(); }
