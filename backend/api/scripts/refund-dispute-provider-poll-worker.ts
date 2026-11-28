import { QueryTypes } from "sequelize";
import { createProviderOperationExecutor } from "../src/platform/provider-operation-governance-p214.mjs";
import { sequelize } from "../src/db/index.js";
import { withTenantTransaction } from "../src/tenancy/context.js";
import { syncRefundDisputeProviderSnapshot, type ProviderDisputeSnapshotStatus } from "../src/billing/refund-recovery-service.js";

type Adapter = { baseUrl: string; apiToken: string };
type Snapshot = { eventId: string; status: ProviderDisputeSnapshotStatus; occurredAt: string; providerReference?: string };
const boundedInteger = (value: string | undefined, fallback: number, min: number, max: number) => {
  const parsed = Number(value ?? fallback);
  return Number.isFinite(parsed) ? Math.min(Math.max(Math.trunc(parsed), min), max) : fallback;
};
const pollMs = boundedInteger(process.env.REFUND_DISPUTE_PROVIDER_POLL_MS, 300000, 30000, 3600000);
const batchSize = boundedInteger(process.env.REFUND_DISPUTE_PROVIDER_POLL_BATCH_SIZE, 50, 1, 200);
let adapters: Record<string, Adapter> = {};
try {
  const parsed = JSON.parse(process.env.REFUND_DISPUTE_POLLING_ADAPTERS_JSON ?? "{}");
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid adapter map");
  for (const [provider, value] of Object.entries(parsed)) {
    const item = value as Adapter;
    const url = new URL(item.baseUrl);
    if (!provider || !item.apiToken || (url.protocol !== "https:" && !(process.env.NODE_ENV === "development" && ["localhost","127.0.0.1"].includes(url.hostname))))
      throw new Error(`invalid dispute polling adapter: ${provider}`);
    adapters[provider] = item;
  }
} catch { throw new Error("REFUND_DISPUTE_POLLING_ADAPTERS_JSON is invalid"); }
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
let running = true;
process.on("SIGINT", () => { running = false; });
process.on("SIGTERM", () => { running = false; });

async function runOnce() {
  const tenants = await sequelize.query<{id:string}>("SELECT id FROM tenant.tenants WHERE status='active' ORDER BY id", { type: QueryTypes.SELECT });
  let checked = 0, synced = 0, failed = 0;
  for (const tenant of tenants) {
    const disputes = await withTenantTransaction(tenant.id, tx => sequelize.query<any>(`SELECT id,created_by,provider_code,provider_dispute_id
      FROM billing.refund_disputes WHERE tenant_id=:tenantId AND status IN ('open','evidence_submitted')
      ORDER BY COALESCE(last_provider_poll_at,'epoch'::timestamptz),id LIMIT :batchSize`, { replacements: { tenantId: tenant.id, batchSize }, type: QueryTypes.SELECT, transaction: tx }));
    for (const dispute of disputes) {
      const adapter = adapters[dispute.provider_code];
      if (!adapter) continue;
      checked++;
      try {
        const endpoint = new URL(`/disputes/${encodeURIComponent(dispute.provider_dispute_id)}`, adapter.baseUrl);
        const execute = createProviderOperationExecutor({ tenantId: tenant.id, providerCode: dispute.provider_code, actorId: dispute.created_by, endpoint: adapter.baseUrl });
        const body = await execute('provider.read', async ({ operationId }) => {
          const response = await fetch(endpoint, { redirect: "error", headers: { authorization: `Bearer ${adapter.apiToken}`, accept: "application/json", "x-provider-operation-id": operationId }, signal: AbortSignal.timeout(10000) });
          if (!response.ok) throw new Error(`provider_http_${response.status}`);
          const contentLength = Number(response.headers.get("content-length") ?? 0);
          if (contentLength > 65536) throw new Error("provider_snapshot_too_large");
          const responseText = await response.text();
          if (responseText.length > 65536) throw new Error("provider_snapshot_too_large");
          const parsed = JSON.parse(responseText) as Snapshot;
          if (!parsed || typeof parsed.eventId !== "string" || !["needs_response","under_review","won","lost","closed"].includes(parsed.status) ||
              typeof parsed.occurredAt !== "string" || Number.isNaN(Date.parse(parsed.occurredAt))) throw new Error("invalid_provider_snapshot");
          return parsed;
        });
        const result = await syncRefundDisputeProviderSnapshot(tenant.id, dispute.created_by, dispute.id, {
          providerEventId: body.eventId, providerStatus: body.status, occurredAt: body.occurredAt,
          providerReference: body.providerReference ?? dispute.provider_dispute_id,
          note: `Provider polling snapshot ${body.eventId}`
        });
        if (!result.replayed) synced++;
      } catch (error) {
        failed++;
        process.stderr.write(`dispute_poll_failed tenant=${tenant.id} dispute=${dispute.id} reason=${String(error).slice(0,160)}\n`);
      } finally {
        await withTenantTransaction(tenant.id, tx => sequelize.query(`UPDATE billing.refund_disputes
          SET last_provider_poll_at=now() WHERE tenant_id=:tenantId AND id=:disputeId`,
          { replacements: { tenantId: tenant.id, disputeId: dispute.id }, transaction: tx }));
      }
    }
  }
  if (checked) process.stdout.write(`dispute_poll checked=${checked} synced=${synced} failed=${failed}\n`);
}

try {
  while (running) { await runOnce(); await sleep(pollMs); }
} finally { await sequelize.close(); }
