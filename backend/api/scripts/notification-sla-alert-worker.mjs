import pg from 'pg';
const {Pool}=pg;
if(!process.env.DATABASE_URL)throw new Error('DATABASE_URL is required');
const pool=new Pool({connectionString:process.env.DATABASE_URL,max:2,ssl:process.env.DATABASE_SSL==='true'?{rejectUnauthorized:true}:undefined});
const n=(key,fallback,min=1)=>Math.max(min,Number(process.env[key]??fallback));
const thresholds={pendingAgeMinutes:n('NOTIFICATION_SLA_PENDING_MINUTES',30),unknownAgeMinutes:n('NOTIFICATION_SLA_UNKNOWN_MINUTES',30),providerFailureCount:n('NOTIFICATION_SLA_PROVIDER_FAILURE_COUNT',10),fallbackFailureCount:n('NOTIFICATION_SLA_FALLBACK_FAILURE_COUNT',5)};
const batchWindowMinutes=n('NOTIFICATION_SLA_ALERT_WINDOW_MINUTES',60);
try{
 const c=await pool.connect();try{await c.query('BEGIN');
 const {rows:tenants}=await c.query(`SELECT tenant_id,
 count(*) FILTER(WHERE status IN ('pending','processing') AND created_at<now()-make_interval(mins=>$1))::int pending_over_age,
 count(*) FILTER(WHERE provider_outcome_unknown_at<now()-make_interval(mins=>$2))::int unknown_outcomes,
 count(*) FILTER(WHERE provider_delivery_status IN ('bounced','complained','permanently_failed') AND provider_status_at>=now()-interval '1 hour')::int provider_failures,
 count(*) FILTER(WHERE idempotency_key LIKE 'notification-fallback:%' AND provider_delivery_status IN ('bounced','complained','permanently_failed') AND provider_status_at>=now()-interval '1 hour')::int fallback_failures
 FROM identity.notification_outbox WHERE created_at>=now()-interval '7 days' GROUP BY tenant_id`,[thresholds.pendingAgeMinutes,thresholds.unknownAgeMinutes]);
 const start=new Date(Math.floor(Date.now()/(batchWindowMinutes*60000))*batchWindowMinutes*60000);
 let inserted=0;
 for(const t of tenants){const checks=[['pending_over_sla',t.pending_over_age,1,'warning'],['unknown_outcome',t.unknown_outcomes,1,'critical'],['provider_failure_spike',t.provider_failures,thresholds.providerFailureCount,'warning'],['fallback_failure_spike',t.fallback_failures,thresholds.fallbackFailureCount,'warning']];
  for(const [key,count,limit,severity] of checks){if(Number(count)<Number(limit))continue;
   const r=await c.query(`INSERT INTO identity.notification_sla_alert_events(tenant_id,alert_key,severity,observed_count,threshold_count,window_started_at,window_ended_at,details)
    VALUES($1,$2,$3,$4,$5,$6,$6+make_interval(mins=>$7),jsonb_build_object('source','notification-sla-alert-worker')) ON CONFLICT(tenant_id,alert_key,window_started_at) DO NOTHING RETURNING id`,[t.tenant_id,key,Number(count)>=Number(limit)*2?'critical':severity,count,limit,start,batchWindowMinutes]);inserted+=r.rowCount??0;
  }
 }
 await c.query('COMMIT');process.stdout.write(JSON.stringify({tenants:tenants.length,alertsInserted:inserted,thresholds})+'\\n');
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}finally{await pool.end();}
