import { QueryTypes } from "sequelize";
import { sequelize } from "../src/db/index.js";
import { withTenantTransaction } from "../src/tenancy/context.js";
import { reconcileRefundRetryJob } from "../src/billing/refund-recovery-service.js";

// This worker performs read-only provider status lookups. It never dispatches
// another refund and never marks a refund intent financially confirmed.
const pollMs = Math.min(Math.max(Number(process.env.REFUND_RECONCILIATION_POLL_MS ?? 60000), 15000), 300000);
const batchSize = Math.min(Math.max(Number(process.env.REFUND_RECONCILIATION_BATCH_SIZE ?? 10), 1), 50);
const minAgeSeconds = Math.min(Math.max(Number(process.env.REFUND_RECONCILIATION_MIN_AGE_SECONDS ?? 120), 30), 3600);
let running = true;
process.on("SIGINT", () => { running = false; });
process.on("SIGTERM", () => { running = false; });

async function runOnce() {
  const tenants = await sequelize.query<{ id: string }>(
    "SELECT id FROM tenant.tenants WHERE status='active' ORDER BY id", { type: QueryTypes.SELECT });
  let checked = 0, unresolved = 0, unavailable = 0;
  for (const tenant of tenants) {
    const jobs = await withTenantTransaction(tenant.id, tx => sequelize.query<{ id: string }>(`
      SELECT j.id FROM billing.refund_retry_jobs j
      JOIN billing.refund_intents r ON r.tenant_id=j.tenant_id AND r.id=j.new_refund_intent_id
      WHERE j.tenant_id=:tenantId AND j.status='outcome_unknown' AND r.status='pending'
        AND j.updated_at <= now() - (:age * interval '1 second')
      ORDER BY j.updated_at,j.id LIMIT :batchSize`, {
        replacements: { tenantId: tenant.id, age: minAgeSeconds, batchSize },
        type: QueryTypes.SELECT, transaction: tx
      }));
    for (const job of jobs) {
      try {
        const result = await reconcileRefundRetryJob(tenant.id, "system:refund-reconciliation-worker", job.id,
          "Scheduled read-only provider status reconciliation");
        checked++;
        if (result.status === "outcome_unknown") unresolved++;
      } catch (error) {
        unavailable++;
        const code = error instanceof Error ? error.message : "unknown";
        // The service writes a durable reconciliation_unavailable event. Move
        // updated_at forward only for a still-ambiguous job to apply the same
        // minimum-age backoff after endpoint/network errors.
        await withTenantTransaction(tenant.id, tx => sequelize.query(`
          UPDATE billing.refund_retry_jobs j SET updated_at=now()
          WHERE j.tenant_id=:tenantId AND j.id=:jobId AND j.status='outcome_unknown'
            AND EXISTS(SELECT 1 FROM billing.refund_intents r WHERE r.tenant_id=j.tenant_id
              AND r.id=j.new_refund_intent_id AND r.status='pending')`,
          { replacements: { tenantId: tenant.id, jobId: job.id }, transaction: tx }));
        process.stderr.write(`refund_provider_reconciliation_unavailable tenant=${tenant.id} job=${job.id} code=${code}\n`);
      }
    }
  }
  if (checked || unavailable) process.stdout.write(`Refund provider reconciliation: checked=${checked} unresolved=${unresolved} unavailable=${unavailable}\n`);
}

try {
  while (running) { await runOnce(); await new Promise(resolve => setTimeout(resolve, pollMs)); }
} finally { await sequelize.close(); }
