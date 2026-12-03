import pg from 'pg';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { classifyNotificationFailure } from '../src/notifications/delivery-failure-policy.mjs';

for (const envPath of [resolve(process.cwd(), '.env'), resolve(process.cwd(), '../../.env')]) {
  try {
    const source = await readFile(envPath, 'utf8');
    for (const line of source.split(/\\r?\\n/)) {
      const m = line.match(/^\\s*([A-Za-z_][A-Za-z0-9_]*)\\s*=\\s*(.*)\\s*$/);
      if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['\\"])(.*)\\1$/, '$2');
    }
    break;
  } catch {}
}

const { Pool } = pg;
const databaseUrl = process.env.DATABASE_URL;
const pollMs = Number(process.env.NOTIFICATION_POLL_MS ?? 3000);
const batchSize = Math.min(50, Math.max(1, Number(process.env.NOTIFICATION_BATCH_SIZE ?? 10)));
const providers = {
  email: { url: process.env.EMAIL_PROVIDER_URL, key: process.env.EMAIL_PROVIDER_API_KEY },
  sms: { url: process.env.SMS_PROVIDER_URL, key: process.env.SMS_PROVIDER_API_KEY },
  push: { url: process.env.EXPO_PUSH_URL ?? 'https://exp.host/--/api/v2/push/send', key: process.env.EXPO_ACCESS_TOKEN }
};
if (!databaseUrl) throw new Error('DATABASE_URL is required');
const enabledChannels = Object.entries(providers)
  .filter(([channel, config]) => channel === 'push' ? process.env.EXPO_PUSH_ENABLED === 'true' : Boolean(config.url && config.key))
  .map(([channel]) => channel);
if (!enabledChannels.length) throw new Error('Configure email/SMS providers or set EXPO_PUSH_ENABLED=true for Expo push delivery');
for (const channel of enabledChannels) {
  const url = new URL(providers[channel].url);
  if (url.protocol !== 'https:' && !(process.env.NODE_ENV === 'development' && ['localhost', '127.0.0.1'].includes(url.hostname)))
    throw new Error(`${channel.toUpperCase()}_PROVIDER_URL must use HTTPS outside local development`);
}
const pool = new Pool({ connectionString: databaseUrl, max: 3, ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : undefined });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function claimBatch() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`UPDATE identity.notification_outbox
      SET status='dead_letter',lease_expires_at=NULL,last_error_code='MAX_ATTEMPTS_EXCEEDED',updated_at=now()
      WHERE status='processing' AND lease_expires_at<now() AND attempts>=max_attempts`);
    const { rows } = await client.query(`
      SELECT id,tenant_id,user_id,channel,template_code,destination,payload,idempotency_key,attempts,max_attempts,
        fallback_channel,fallback_destination,fallback_verified_at,fallback_dispatched_at,provider_delivery_status
      FROM identity.notification_outbox
      WHERE channel = ANY($2::text[]) AND available_at<=now()
        AND (status IN ('pending','failed') OR (status='processing' AND lease_expires_at<now()))
        AND attempts<max_attempts AND COALESCE(provider_delivery_status,'pending')='pending'
        AND COALESCE(delivery_failure_class,'transient')<>'permanent'
      ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT $1`, [batchSize, enabledChannels]);
    for (const row of rows) await client.query(`UPDATE identity.notification_outbox
      SET status='processing',attempts=attempts+1,lease_expires_at=now()+interval '2 minutes',updated_at=now()
      WHERE id=$1`, [row.id]);
    for (const row of rows) {
      await client.query(`SELECT set_config('app.tenant_id',$1,true)`, [row.tenant_id ?? '']);
      await client.query(`INSERT INTO identity.notification_delivery_attempts(outbox_id,tenant_id,attempt_number,event_type) VALUES($1,$2,$3,'claimed') ON CONFLICT DO NOTHING`, [row.id, row.tenant_id, row.attempts + 1]);
    }
    await client.query('COMMIT');
    return rows;
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}

async function updateDeliveryOutcome(row, status, errorCode = null, failureClass = null) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.tenant_id',$1,true)`, [row.tenant_id ?? '']);
    const result = await client.query(`UPDATE identity.notification_outbox
      SET status=$2, delivery_failure_class=$4, sent_at=CASE WHEN $2='sent' THEN now() ELSE sent_at END,
          available_at=CASE WHEN $2='failed' THEN now()+make_interval(secs=>LEAST(3600,power(2,LEAST(attempts,10))::int*30)) ELSE available_at END,
          lease_expires_at=NULL,last_error_code=$3,updated_at=now()
      WHERE id=$1 AND status='processing' RETURNING id`, [row.id, status, errorCode, failureClass]);
    if (result.rows[0]) await client.query(`INSERT INTO identity.notification_delivery_attempts(outbox_id,tenant_id,attempt_number,event_type,error_code)
      VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`, [row.id,row.tenant_id,row.attempts+1,
        status==='sent'?'sent':status==='dead_letter'?'dead_letter':status==='cancelled'?'fallback_cancelled':'failed',errorCode]);
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}

async function fallbackStillAllowed(row) {
  const match = String(row.idempotency_key ?? '').match(/^notification-fallback:([0-9a-f-]{36}):(email|sms)$/i);
  if (!match) return true;
  if (!row.tenant_id || !row.user_id) return false;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.tenant_id',$1,true)`, [row.tenant_id]);
    const { rows } = await client.query(`SELECT 1
      FROM identity.notification_outbox child
      JOIN identity.notification_outbox parent ON parent.id=$2 AND parent.fallback_outbox_id=child.id
        AND parent.tenant_id=child.tenant_id AND parent.user_id=child.user_id AND parent.fallback_dispatched_at IS NOT NULL
      JOIN identity.notification_fallback_policies policy ON policy.tenant_id=child.tenant_id AND policy.enabled=true
      JOIN commerce.customers customer ON customer.tenant_id=child.tenant_id AND customer.user_id=child.user_id
      JOIN commerce.customer_verified_notification_contacts contact ON contact.tenant_id=customer.tenant_id
        AND contact.customer_id=customer.id AND contact.channel=child.channel AND contact.destination=child.destination
        AND contact.verified_at IS NOT NULL AND contact.fallback_opted_in_at IS NOT NULL AND contact.revoked_at IS NULL
      WHERE child.id=$1 AND child.tenant_id=$3 AND child.user_id=$4
        AND ((parent.channel='email' AND child.channel='sms' AND policy.email_to_sms=true)
          OR (parent.channel='sms' AND child.channel='email' AND policy.sms_to_email=true))`,
      [row.id, match[1], row.tenant_id, row.user_id]);
    await client.query('COMMIT');
    return Boolean(rows[0]);
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}

async function deliver(row) {
  if (String(row.idempotency_key ?? '').startsWith('notification-fallback:') && !(await fallbackStillAllowed(row))) {
    await updateDeliveryOutcome(row, 'cancelled', 'FALLBACK_POLICY_OR_CONTACT_REVOKED');
    return;
  }
  const provider = providers[row.channel];
  if (row.channel === 'push') {
    let httpStatus = null;
    try {
      const payload = row.payload && typeof row.payload === 'object' ? row.payload : {};
      const headers = { 'content-type': 'application/json', ...(provider.key ? { authorization: `Bearer ${provider.key}` } : {}) };
      const response = await fetch(provider.url, { method: 'POST', headers,
        body: JSON.stringify({ to: row.destination, title: String(payload.title ?? 'Order update').slice(0, 100),
          body: String(payload.body ?? 'Your order has an update.').slice(0, 240), data: payload.data ?? {},
          sound: 'default', priority: 'high', channelId: 'orders' }) });
      httpStatus = response.status;
      const result = await response.json().catch(() => ({}));
      const ticket = Array.isArray(result.data) ? result.data[0] : result.data;
      if (!response.ok || ticket?.status === 'error') throw new Error(`EXPO_PUSH_${ticket?.details?.error ?? response.status}`);
      await updateDeliveryOutcome(row, 'sent'); return;
    } catch (error) {
      const code = String(error?.message ?? 'EXPO_PUSH_FAILED').replace(/[^A-Za-z0-9_:-]/g, '_').slice(0, 80);
      const failureClass = classifyNotificationFailure({ httpStatus, networkFailure: httpStatus === null });
      const terminal = failureClass === 'permanent' || row.attempts + 1 >= row.max_attempts;
      await updateDeliveryOutcome(row, terminal ? 'dead_letter' : 'failed', code, failureClass); return;
    }
  }
  let deliveryError = null;
  let httpStatus = null;
  try {
    const response = await fetch(provider.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${provider.key}`, 'idempotency-key': row.id },
      body: JSON.stringify({ to: row.destination, channel: row.channel, template: row.template_code, data: row.payload })
    });
    if (!response.ok) {
      httpStatus = response.status;
      throw new Error(`${row.channel.toUpperCase()}_PROVIDER_HTTP_${response.status}`);
    }
  } catch (error) {
    deliveryError = String(error?.message ?? 'DELIVERY_FAILED').replace(/[^A-Za-z0-9_:-]/g, '_').slice(0, 80);
  }
  if (deliveryError) {
    const failureClass = classifyNotificationFailure({ httpStatus, networkFailure: httpStatus === null });
    const terminal = failureClass === 'permanent' || row.attempts + 1 >= row.max_attempts;
    await updateDeliveryOutcome(row, terminal ? 'dead_letter' : 'failed', deliveryError, failureClass);
  } else await updateDeliveryOutcome(row, 'sent');
}

try {
  let running = true;
  process.on('SIGINT', () => { running = false; });
  process.on('SIGTERM', () => { running = false; });
  while (running) {
    const rows = await claimBatch();
    for (const row of rows) await deliver(row);
    if (!rows.length) await sleep(pollMs);
  }
} finally { await pool.end(); }
