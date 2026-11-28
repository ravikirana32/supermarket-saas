import { QueryTypes } from "sequelize";
import { sequelize } from "../src/db/index.js";
import { withTenantTransaction } from "../src/tenancy/context.js";

const pollMs = Math.min(Math.max(Number(process.env.POS_PARTIAL_PAYMENT_ALERT_POLL_MS ?? 30000), 5000), 300000);
const batchSize = Math.min(Math.max(Number(process.env.POS_PARTIAL_PAYMENT_ALERT_BATCH_SIZE ?? 50), 1), 200);
let running = true;
process.on("SIGINT", () => { running = false; });
process.on("SIGTERM", () => { running = false; });

/** Queues one tenant-scoped customer alert per expired partial-payment recovery case. */
async function runOnce() {
  const tenants = await sequelize.query<{ id: string }>(
    "SELECT id FROM tenant.tenants WHERE status='active' ORDER BY id", { type: QueryTypes.SELECT });
  let queued = 0;
  for (const tenant of tenants) {
    const count = await withTenantTransaction(tenant.id, async tx => {
      const rows = await sequelize.query<{ id: string }>(`
        WITH candidates AS (
          SELECT c.id, c.tenant_id, c.bill_id, u.id AS user_id,
            CASE WHEN NULLIF(btrim(u.email),'') IS NOT NULL THEN 'email' ELSE 'sms' END AS channel,
            COALESCE(NULLIF(btrim(u.email),''),NULLIF(btrim(u.phone),'')) AS destination,
            b.bill_number, b.currency_code
          FROM billing.pending_payment_recovery_cases c
          JOIN billing.bills b ON b.id=c.bill_id AND b.tenant_id=c.tenant_id
          JOIN commerce.customers customer ON customer.id=CASE
            WHEN b.customer_reference ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
            THEN b.customer_reference::uuid ELSE NULL END
            AND customer.tenant_id=b.tenant_id AND customer.status='active'
          JOIN identity.users u ON u.id=customer.user_id AND u.status='active'
          WHERE c.tenant_id=:tenantId AND c.status='open' AND c.alert_queued_at IS NULL
            AND (NULLIF(btrim(u.email),'') IS NOT NULL OR NULLIF(btrim(u.phone),'') IS NOT NULL)
          ORDER BY c.created_at,c.id LIMIT :batchSize FOR UPDATE OF c SKIP LOCKED
        ), inserted AS (
          INSERT INTO identity.notification_outbox
            (tenant_id,user_id,channel,template_code,destination,payload,idempotency_key)
          SELECT tenant_id,user_id,channel,'commerce.pos_partial_payment.expired',destination,
            jsonb_build_object('recoveryCaseId',id,'billNumber',bill_number,
              'paidMinor',(SELECT paid_minor::text FROM billing.pending_payment_recovery_cases x WHERE x.id=candidates.id AND x.tenant_id=candidates.tenant_id),
              'balanceMinor',(SELECT balance_minor::text FROM billing.pending_payment_recovery_cases x WHERE x.id=candidates.id AND x.tenant_id=candidates.tenant_id),
              'currencyCode',currency_code,'status','payment_recovery_required'),
            'pos-partial-payment-expired:'||id::text
          FROM candidates
          ON CONFLICT(idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING
          RETURNING idempotency_key
        )
        UPDATE billing.pending_payment_recovery_cases c SET alert_queued_at=now()
        FROM candidates x
        WHERE c.tenant_id=x.tenant_id AND c.id=x.id
        RETURNING c.id`, {
        replacements: { tenantId: tenant.id, batchSize }, type: QueryTypes.SELECT, transaction: tx
      });
      return rows.length;
    });
    queued += count;
  }
  if (queued) process.stdout.write(`POS partial-payment expiry alerts: queued=${queued}\n`);
}

try {
  while (running) { await runOnce(); await new Promise(resolve => setTimeout(resolve, pollMs)); }
} finally { await sequelize.close(); }
