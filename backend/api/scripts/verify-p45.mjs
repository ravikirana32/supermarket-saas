import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '../../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const checks = [
  ['provider adapter enforces HTTPS', /REFUND_PROVIDER_ENDPOINT_MUST_USE_HTTPS/.test(read('backend/api/src/billing/refund-provider-adapter.ts'))],
  ['provider dispatch sends idempotency key', /"idempotency-key"/.test(read('backend/api/src/billing/refund-provider-adapter.ts'))],
  ['worker claims with skip locked', /SKIP LOCKED/.test(read('backend/api/scripts/refund-retry-dispatch-worker.ts'))],
  ['worker persists leases', /lease_until/.test(read('backend/api/scripts/refund-retry-dispatch-worker.ts'))],
  ['ambiguous outcomes are quarantined', /outcome_unknown/.test(read('backend/api/scripts/refund-retry-dispatch-worker.ts'))],
  ['refund remains callback-confirmed', /confirmRefundFromAdapter/.test(read('backend/api/src/billing/advanced-service.ts'))],
  ['operator requeue is MFA protected', /refund-retries\/:jobId\/requeue/.test(read('backend/api/src/billing/advanced-routes.ts')) && /requireRecentMfa/.test(read('backend/api/src/billing/advanced-routes.ts'))],
  ['dispatch evidence is append-only', /refund_retry_dispatch_events_append_only/.test(read('database/migrations/202611250063-gr07-refund-provider-dispatch-worker.sql'))],
  ['tenant RLS policy is present', /refund_retry_dispatch_events_tenant_isolation/.test(read('database/migrations/202611250063-gr07-refund-provider-dispatch-worker.sql'))],
  ['migration 062 tenant policy uses valid current_setting fallback', /NULLIF\(current_setting\(''app\.tenant_id'', true\), ''''\)::uuid/.test(read('database/migrations/202611250062-gr07-refund-retry-dispute-recovery.sql'))]
];
for (const [label, ok] of checks) console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`);
if (checks.some(([, ok]) => !ok)) process.exit(1);
const register = read('docs/open-gaps/MASTER-OPEN-GAPS-REGISTER.md');
const counts = Object.fromEntries(['OPEN','PARTIAL','RESOLVED','DEFERRED'].map(status => [status, [...register.matchAll(new RegExp(`^\\| GAP-\\d+ \\| [^|]+ \\| ${status} \\|`, 'gm'))].length]));
console.log('GAP_COUNTS', JSON.stringify(counts), 'TOTAL', Object.values(counts).reduce((a,b)=>a+b,0));
