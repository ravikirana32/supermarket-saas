import pg from 'pg';
const {Pool}=pg;
if(!process.env.DATABASE_URL)throw new Error('DATABASE_URL is required');
const pool=new Pool({connectionString:process.env.DATABASE_URL,max:2,ssl:process.env.DATABASE_SSL==='true'?{rejectUnauthorized:true}:undefined});
const ageMinutes=Math.max(10,Number(process.env.NOTIFICATION_OUTCOME_UNKNOWN_MINUTES??30));
const batchSize=Math.min(500,Math.max(1,Number(process.env.NOTIFICATION_RECONCILIATION_BATCH_SIZE??100)));
try{
 const client=await pool.connect();
 try{
  await client.query('BEGIN');
  const {rows}=await client.query(`WITH candidates AS (
    SELECT id,tenant_id,attempts FROM identity.notification_outbox
    WHERE status='sent' AND provider_delivery_status IS NULL AND provider_outcome_unknown_at IS NULL
      AND sent_at<now()-make_interval(mins=>$1)
      AND NOT EXISTS (SELECT 1 FROM identity.notification_provider_events e WHERE e.outbox_id=identity.notification_outbox.id)
    ORDER BY sent_at FOR UPDATE SKIP LOCKED LIMIT $2
   ), marked AS (
    UPDATE identity.notification_outbox o SET provider_outcome_unknown_at=now(),updated_at=now()
    FROM candidates c WHERE o.id=c.id AND o.tenant_id=c.tenant_id
    RETURNING o.id,o.tenant_id,o.attempts
   )
   INSERT INTO identity.notification_delivery_attempts(outbox_id,tenant_id,attempt_number,event_type,error_code)
   SELECT id,tenant_id,GREATEST(1,attempts),'outcome_unknown','PROVIDER_CALLBACK_NOT_RECEIVED'
   FROM marked ON CONFLICT DO NOTHING RETURNING outbox_id`,[ageMinutes,batchSize]);
  await client.query('COMMIT');
  process.stdout.write(JSON.stringify({marked:rows.length,ageMinutes})+'\\n');
 }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
}finally{await pool.end();}
