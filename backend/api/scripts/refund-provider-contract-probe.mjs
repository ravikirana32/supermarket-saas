import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const temp = mkdtempSync(join(tmpdir(), 'refund-provider-contract-'));
let checks = 0;
const check = (condition, message) => { assert.ok(condition, message); checks += 1; };
const equal = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks += 1; };
const rejects = async (fn, code) => {
  await assert.rejects(() => Promise.resolve().then(fn), error => error instanceof Error && error.message === code);
  checks += 1;
};

try {
  execFileSync('tsc', ['--target', 'ES2022', '--module', 'NodeNext', '--moduleResolution', 'NodeNext', '--strict', '--skipLibCheck',
    '--outDir', temp, join(root, 'src/billing/refund-provider-conformance.ts'), join(root, 'src/billing/refund-provider-adapter.ts'),
    join(root, 'src/billing/refund-recovery-contract.ts'), join(root, 'src/billing/provider-event-contract.ts')], { stdio: 'pipe' });
  writeFileSync(join(temp, 'package.json'), '{"type":"module"}');
  const adapter = await import(pathToFileURL(join(temp, 'refund-provider-adapter.js')).href);
  const { parseRefundProviderAdapterConfig, dispatchProviderRefund, reconcileProviderRefund,
    classifyRefundProviderHttpOutcome, summarizeRefundProviderAdapterConfig } = adapter;
  const recovery = await import(pathToFileURL(join(temp, 'refund-recovery-contract.js')).href);
  const events = await import(pathToFileURL(join(temp, 'provider-event-contract.js')).href);
  const token = '1234567890123456';
  const baseRequest = { refundIntentId: 'refund-uuid', providerCode: 'acme', amountMinor: '1250', currencyCode: 'INR', idempotencyKey: 'stable-refund-key' };
  const baseConfig = { endpoint: 'https://provider.example/refunds', statusEndpoint: 'https://provider.example/status', bearerToken: token };
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
  const originalFetch = globalThis.fetch;

  // Capability matrix: dispatch + lookup, dispatch-only, and lookup-only.
  const profiles = parseRefundProviderAdapterConfig(JSON.stringify({
    acme: { ...baseConfig, statusAliases: { paid_out: 'accepted', declined: 'rejected', queued: 'processing', missing: 'not_found' } },
    dispatch_only: { endpoint: baseConfig.endpoint, bearerToken: token, supportsDispatch: true, supportsStatusLookup: false },
    lookup_only: { statusEndpoint: baseConfig.statusEndpoint, bearerToken: token, supportsDispatch: false, supportsStatusLookup: true,
      statusAliases: { paid_out: 'accepted' } }
  }));
  equal(summarizeRefundProviderAdapterConfig(profiles), {
    configuredProviderCount: 3, configuredDispatchProviderCount: 2, configuredStatusProviderCount: 2,
    providerCodes: ['acme', 'dispatch_only', 'lookup_only']
  }, 'capability diagnostics');
  check(profiles.lookup_only.endpoint === undefined && profiles.dispatch_only.statusEndpoint === undefined, 'capability-specific endpoints');
  await rejects(() => Promise.resolve(parseRefundProviderAdapterConfig(JSON.stringify({ bad: { endpoint: baseConfig.endpoint, bearerToken: token, supportsStatusLookup: true } }))),
    'REFUND_PROVIDER_STATUS_ENDPOINT_REQUIRED_FOR_CAPABILITY');
  await rejects(() => Promise.resolve(parseRefundProviderAdapterConfig(JSON.stringify({ bad: { ...baseConfig, supportsDispatch: false, supportsStatusLookup: false } }))),
    'REFUND_PROVIDER_HAS_NO_SUPPORTED_CAPABILITIES');

  // Dispatch acceptance, request identity, and provider reference normalization.
  let captured;
  globalThis.fetch = async (url, init) => { captured = { url: String(url), init }; return json({ providerReference: ' provider-ref-1 ' }); };
  const accepted = await dispatchProviderRefund(profiles.acme, baseRequest);
  equal(accepted, { accepted: true, outcome: 'accepted', providerReference: 'provider-ref-1', statusCode: 200 }, 'accepted dispatch');
  equal(new Headers(captured.init.headers).get('idempotency-key'), baseRequest.idempotencyKey, 'stable idempotency header');
  equal(new Headers(captured.init.headers).get('x-refund-intent-id'), baseRequest.refundIntentId, 'refund intent header');
  equal(JSON.parse(captured.init.body).amountMinor, '1250', 'minor-unit payload');
  equal(captured.init.method, 'POST', 'dispatch method');

  // Definitive versus ambiguous HTTP matrix. In particular 408/409/425/429 must not be requeue-safe.
  for (const status of [400, 401, 403, 404, 422]) {
    globalThis.fetch = async () => json({ error: 'ignored' }, status);
    const result = await dispatchProviderRefund(profiles.acme, baseRequest);
    equal(result.outcome, 'rejected', `definitive rejection ${status}`);
    equal(classifyRefundProviderHttpOutcome(status), 'rejected', `HTTP classification ${status}`);
  }
  for (const status of [408, 409, 425, 429, 500, 502, 503, 504]) {
    globalThis.fetch = async () => json({ error: 'ignored' }, status);
    const result = await dispatchProviderRefund(profiles.acme, baseRequest);
    equal(result.outcome, 'unknown', `ambiguous outcome ${status}`);
    equal(classifyRefundProviderHttpOutcome(status), 'unknown', `HTTP classification ${status}`);
  }
  equal(classifyRefundProviderHttpOutcome(302), 'unknown', 'redirect classification');

  // Fail-closed request/response contracts.
  let calls = 0;
  globalThis.fetch = async () => { calls += 1; return json({ providerReference: 'ok' }); };
  await rejects(() => dispatchProviderRefund(profiles.acme, { ...baseRequest, originalProviderReference: 'ref\nInjected: true' }),
    'INVALID_REFUND_PROVIDER_DISPATCH_REQUEST');
  await rejects(() => dispatchProviderRefund(profiles.acme, { ...baseRequest, amountMinor: '0' }), 'INVALID_REFUND_PROVIDER_DISPATCH_REQUEST');
  await rejects(() => dispatchProviderRefund(profiles.acme, { ...baseRequest, providerCode: 'other' }), 'REFUND_PROVIDER_CODE_MISMATCH');
  check(calls === 0, 'invalid requests rejected before network');
  globalThis.fetch = async () => json({ providerReference: '' });
  await rejects(() => dispatchProviderRefund(profiles.acme, baseRequest), 'PROVIDER_ACCEPTED_REFUND_WITHOUT_REFERENCE');
  globalThis.fetch = async () => new Response(' '.repeat(8193), { status: 200, headers: { 'content-type': 'application/json' } });
  await rejects(() => dispatchProviderRefund(profiles.acme, baseRequest), 'REFUND_PROVIDER_RESPONSE_TOO_LARGE');
  globalThis.fetch = async () => new Response('{bad', { status: 200, headers: { 'content-type': 'application/json' } });
  await rejects(() => dispatchProviderRefund(profiles.acme, baseRequest), 'INVALID_REFUND_PROVIDER_RESPONSE');
  globalThis.fetch = async () => new Response('{}', { status: 200, headers: { 'content-type': 'text/plain' } });
  await rejects(() => dispatchProviderRefund(profiles.acme, baseRequest), 'INVALID_REFUND_PROVIDER_CONTENT_TYPE');
  globalThis.fetch = async () => { throw new Error('socket reset'); };
  await rejects(() => dispatchProviderRefund(profiles.acme, baseRequest), 'socket reset');

  // Reconciliation is a GET against the original intent/key and only provider aliases map.
  for (const [raw, expected] of [['paid_out', 'accepted'], ['declined', 'rejected'], ['queued', 'processing'], ['missing', 'not_found']]) {
    globalThis.fetch = async (url, init) => {
      const parsed = new URL(String(url));
      equal(init.method, 'GET', 'reconciliation is read-only');
      equal(parsed.searchParams.get('idempotencyKey'), baseRequest.idempotencyKey, 'reconciliation original idempotency key');
      equal(parsed.searchParams.get('refundIntentId'), baseRequest.refundIntentId, 'reconciliation original intent');
      return json({ status: raw, providerReference: 'provider-ref-1' });
    };
    const result = await reconcileProviderRefund(profiles.acme, { refundIntentId: baseRequest.refundIntentId,
      idempotencyKey: baseRequest.idempotencyKey, providerCode: 'acme' });
    equal(result.status, expected, `provider status alias ${raw}`);
  }
  globalThis.fetch = async () => json({ status: 'unmapped_status', providerReference: null });
  await rejects(() => reconcileProviderRefund(profiles.acme, { refundIntentId: baseRequest.refundIntentId,
    idempotencyKey: baseRequest.idempotencyKey, providerCode: 'acme' }), 'INVALID_REFUND_PROVIDER_STATUS_RESPONSE');
  globalThis.fetch = async () => { throw new Error('should not call'); };
  await rejects(() => dispatchProviderRefund(profiles.lookup_only, baseRequest), 'REFUND_PROVIDER_DISPATCH_NOT_SUPPORTED');
  await rejects(() => reconcileProviderRefund(profiles.dispatch_only, { refundIntentId: baseRequest.refundIntentId,
    idempotencyKey: baseRequest.idempotencyKey, providerCode: 'dispatch_only' }), 'REFUND_PROVIDER_STATUS_LOOKUP_NOT_SUPPORTED');

  // Verify the worker consumes the adapter's three-way outcome, not a simplistic >=500 split.
  const workerSource = readFileSync(join(root, 'scripts/refund-retry-dispatch-worker.ts'), 'utf8');
  check(workerSource.includes('result.outcome === "accepted"'), 'worker handles accepted dispatch outcome');
  check(workerSource.includes('result.outcome === "unknown"'), 'worker routes ambiguous HTTP outcomes to reconciliation');
  check(!workerSource.includes('result.statusCode >= 500'), 'worker no longer treats every sub-500 response as definitive');

  // End-to-end pure lifecycle contracts used by callbacks, worker and operator recovery.
  equal(recovery.refundRetryStatusAfterProviderCallback('cancelled', 'confirmed'), null, 'late callback cannot reopen cancelled retry');
  equal(recovery.refundRetryStatusAfterProviderCallback('outcome_unknown', 'confirmed'), 'submitted', 'authenticated confirmation synchronizes retry');
  equal(recovery.refundRetryStatusAfterProviderCallback('outcome_unknown', 'failed'), 'dispatch_failed', 'authenticated failure synchronizes retry');
  check(recovery.canRequeueRefundRetryJob('dispatch_failed', 'pending'), 'only definitive failure with pending intent can requeue');
  check(!recovery.canRequeueRefundRetryJob('outcome_unknown', 'pending'), 'ambiguous outcome cannot requeue');
  check(recovery.canDispatchClaimedRefundRetry('dispatching', 'pending', true), 'live claimed pending retry may dispatch');
  check(!recovery.canDispatchClaimedRefundRetry('dispatching', 'confirmed', true), 'terminal refund cannot dispatch');
  equal(recovery.refundRetryStatusAfterProviderReconciliation('processing'), 'outcome_unknown', 'processing remains ambiguous');
  equal(recovery.refundRetryStatusAfterProviderReconciliation('not_found'), 'outcome_unknown', 'not found remains ambiguous');
  equal(recovery.refundRetryStatusAfterProviderReconciliation('accepted'), 'submitted', 'provider acceptance is submitted not confirmed');
  equal(recovery.refundRetryOperatorRecoveryState('outcome_unknown', 2, 'pending').recoveryAction, 'reconcile_provider_outcome', 'ambiguous operator guidance');
  equal(recovery.refundRetryOperatorRecoveryState('cancelled', 10, 'pending').recoveryAction, 'manual_recovery_required', 'exhausted recovery guidance');
  check(!recovery.canClaimRefundRetryDispatch('ready', 10), 'attempt ceiling prevents further dispatch');
  const identity = { ownerId: 'refund-1', providerReference: 'ref-1', payloadHash: 'hash-1', eventType: 'refund_confirmed' };
  equal(events.resolveProviderEventDisposition(identity, { ...identity }, false), 'replay', 'exact provider event replay');
  equal(events.resolveProviderEventDisposition(null, identity, false), 'process', 'new provider event');
  equal(events.resolveProviderEventDisposition(null, identity, true), 'reconciliation_required', 'new event for confirmed refund requires reconciliation');
  await rejects(() => Promise.resolve().then(() => events.resolveProviderEventDisposition(identity, { ...identity, payloadHash: 'different' }, false)),
    'PROVIDER_EVENT_ID_REUSED_WITH_DIFFERENT_PAYLOAD');

  globalThis.fetch = originalFetch;
  console.log(`Refund provider conformance probe: ${checks} assertions PASS`);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
