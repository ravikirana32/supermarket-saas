import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const temp = mkdtempSync(join(tmpdir(), 'refund-provider-http-'));
let checks = 0;
const check = (condition, message) => { assert.ok(condition, message); checks += 1; };
const equal = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks += 1; };
const rejects = async (fn, code) => {
  await assert.rejects(() => Promise.resolve().then(fn), error => error instanceof Error && error.message === code);
  checks += 1;
};
const seen = [];
const server = createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  seen.push({ method: req.method, url: req.url, headers: req.headers, body: raw });
  const send = (status, body, contentType = 'application/json') => {
    res.writeHead(status, { 'content-type': contentType });
    res.end(typeof body === 'string' ? body : JSON.stringify(body));
  };
  if (req.url === '/dispatch/accepted') return send(200, { providerReference: 'mock-ref-001' });
  if (req.url === '/dispatch/rejected') return send(422, { error: 'declined' });
  if (req.url === '/dispatch/conflict') return send(409, { error: 'duplicate idempotency key' });
  if (req.url === '/dispatch/rate-limit') return send(429, { error: 'retry later' });
  if (req.url === '/dispatch/server-error') return send(503, { error: 'unavailable' });
  if (req.url === '/dispatch/malformed') return send(200, '{not-json');
  if (req.url === '/dispatch/no-reference') return send(200, { accepted: true });
  if (req.url === '/dispatch/oversized') return send(200, { providerReference: 'x'.repeat(9000) });
  if (req.url === '/dispatch/html') return send(200, '<html>ok</html>', 'text/html');
  if (req.url === '/dispatch/slow') { await new Promise(resolve => setTimeout(resolve, 1300)); return send(200, { providerReference: 'late-ref' }); }
  const evidencePost = req.url.match(/^\/disputes\/([^/]+)\/evidence-submissions$/);
  if (req.method === 'POST' && evidencePost) {
    const fixture = evidencePost[1];
    if (fixture === 'accepted') return send(200, { status: 'received', submissionId: 'evidence-sub-001' });
    if (fixture === 'pending') return send(202, { status: 'queued', submissionId: 'evidence-sub-002' });
    if (fixture === 'rejected') return send(422, { error: 'declined' });
    if (fixture === 'conflict') return send(409, { submissionId: 'evidence-sub-003', error: 'duplicate' });
    if (fixture === 'unknown') return send(200, { status: 'future_state', submissionId: 'evidence-sub-004' });
    if (fixture === 'malformed') return send(200, '{bad-json');
    if (fixture === 'no-id') return send(200, { status: 'received' });
    return send(404, { error: 'not found' });
  }
  const evidenceGet = req.url.match(/^\/disputes\/([^/]+)\/evidence-submissions\/([^/?]+)$/);
  if (req.method === 'GET' && evidenceGet) {
    const fixture = evidenceGet[1];
    if (fixture === 'status-accepted') return send(200, { status: 'received', submissionId: evidenceGet[2], reason: ' accepted\nby provider ' });
    if (fixture === 'status-pending') return send(200, { status: 'queued', submissionId: evidenceGet[2] });
    if (fixture === 'status-rejected') return send(200, { status: 'declined', submissionId: evidenceGet[2], reason: 'evidence invalid' });
    if (fixture === 'status-mismatch') return send(200, { status: 'received', submissionId: 'other-submission' });
    if (fixture === 'status-not-found') return send(404, { error: 'missing' });
    if (fixture === 'status-ambiguous') return send(503, { error: 'unavailable' });
    return send(200, { status: 'future_state', submissionId: evidenceGet[2] });
  }
  if (req.url.startsWith('/status?')) {
    const query = new URL(req.url, 'http://localhost').searchParams;
    if (query.get('idempotencyKey') !== 'stable-key-01' || query.get('refundIntentId') !== 'refund-001') return send(400, { error: 'identity mismatch' });
    const status = query.get('fixture') ?? 'succeeded';
    return send(200, { status, providerReference: 'mock-ref-001' });
  }
  if (req.url === '/storage/presign') return send(200, { url: 'https://storage.local/signed/abc', expiresAt: new Date(Date.now() + 60_000).toISOString() });
  if (req.url === '/storage/wrong-content-type') return send(200, '{"url":"x"}', 'text/plain');
  if (req.url === '/storage/malformed') return send(200, '{broken');
  if (req.url === '/storage/oversized') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ data: 'x'.repeat(17000) })); return; }
  return send(404, { error: 'not found' });
});

try {
  execFileSync('tsc', ['--target', 'ES2022', '--module', 'NodeNext', '--moduleResolution', 'NodeNext', '--strict', '--skipLibCheck',
    '--outDir', temp,
    join(root, 'src/billing/refund-provider-conformance.ts'),
    join(root, 'src/billing/refund-provider-adapter.ts'),
    join(root, 'src/billing/refund-dispute-evidence-storage-contract.ts'),
    join(root, 'src/billing/refund-dispute-evidence-submission-contract.ts'),
    join(root, 'src/billing/refund-dispute-evidence-provider-client.ts')], { stdio: 'pipe' });
  writeFileSync(join(temp, 'package.json'), '{"type":"module"}');
  const adapter = await import(pathToFileURL(join(temp, 'refund-provider-adapter.js')).href);
  const conformance = await import(pathToFileURL(join(temp, 'refund-provider-conformance.js')).href);
  const storage = await import(pathToFileURL(join(temp, 'refund-dispute-evidence-storage-contract.js')).href);
  const submission = await import(pathToFileURL(join(temp, 'refund-dispute-evidence-submission-contract.js')).href);
  const evidenceClient = await import(pathToFileURL(join(temp, 'refund-dispute-evidence-provider-client.js')).href);

  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  const token = 'mock-provider-token-123456789';
  const request = { refundIntentId: 'refund-001', providerCode: 'mockpay', amountMinor: '12500', currencyCode: 'INR', idempotencyKey: 'stable-key-01' };
  const configFor = path => ({ endpoint: `${base}${path}`, statusEndpoint: `${base}/status`, bearerToken: token, timeoutMs: 1000,
    providerCode: 'mockpay', capabilityProfile: conformance.createRefundProviderCapabilityProfile({ providerCode: 'mockpay', supportsDispatch: true,
      supportsStatusLookup: true, statusAliases: { succeeded: 'accepted', declined: 'rejected', pending: 'processing', missing: 'not_found' } }) });

  let result = await adapter.dispatchProviderRefund(configFor('/dispatch/accepted'), request);
  equal(result, { accepted: true, outcome: 'accepted', providerReference: 'mock-ref-001', statusCode: 200 }, 'accepted dispatch result');
  const acceptedCall = seen.find(item => item.url === '/dispatch/accepted');
  equal(acceptedCall.headers['idempotency-key'], 'stable-key-01', 'dispatch sends stable idempotency key');
  equal(JSON.parse(acceptedCall.body).refundIntentId, 'refund-001', 'dispatch sends refund intent identity');

  for (const [path, outcome, code] of [
    ['/dispatch/rejected', 'rejected', 422], ['/dispatch/conflict', 'unknown', 409],
    ['/dispatch/rate-limit', 'unknown', 429], ['/dispatch/server-error', 'unknown', 503]
  ]) {
    result = await adapter.dispatchProviderRefund(configFor(path), request);
    equal(result.outcome, outcome, `${code} dispatch outcome`);
    equal(result.accepted, false, `${code} is not acceptance`);
  }
  await rejects(() => adapter.dispatchProviderRefund(configFor('/dispatch/malformed'), request), 'INVALID_REFUND_PROVIDER_RESPONSE');
  await rejects(() => adapter.dispatchProviderRefund(configFor('/dispatch/no-reference'), request), 'PROVIDER_ACCEPTED_REFUND_WITHOUT_REFERENCE');
  await rejects(() => adapter.dispatchProviderRefund(configFor('/dispatch/oversized'), request), 'REFUND_PROVIDER_RESPONSE_TOO_LARGE');
  await rejects(() => adapter.dispatchProviderRefund(configFor('/dispatch/html'), request), 'INVALID_REFUND_PROVIDER_CONTENT_TYPE');
  await rejects(() => adapter.dispatchProviderRefund(configFor('/dispatch/accepted'), { ...request, amountMinor: '0' }), 'INVALID_REFUND_PROVIDER_DISPATCH_REQUEST');
  await rejects(() => adapter.dispatchProviderRefund(configFor('/dispatch/accepted'), { ...request, providerCode: 'other' }), 'REFUND_PROVIDER_CODE_MISMATCH');

  const statusConfig = configFor('/dispatch/accepted');
  for (const [fixture, expected] of [['succeeded', 'accepted'], ['declined', 'rejected'], ['pending', 'processing'], ['missing', 'not_found']]) {
    const statusUrl = `${base}/status?fixture=${fixture}`;
    const profile = conformance.createRefundProviderCapabilityProfile({ providerCode: 'mockpay', supportsDispatch: true, supportsStatusLookup: true,
      statusAliases: { succeeded: 'accepted', declined: 'rejected', pending: 'processing', missing: 'not_found' } });
    const reconciled = await adapter.reconcileProviderRefund({ ...statusConfig, statusEndpoint: statusUrl, capabilityProfile: profile },
      { refundIntentId: 'refund-001', idempotencyKey: 'stable-key-01', providerCode: 'mockpay' });
    equal(reconciled.status, expected, `status alias ${fixture}`);
  }
  const statusCall = seen.find(item => item.url.startsWith('/status?fixture=succeeded'));
  check(statusCall.url.includes('idempotencyKey=stable-key-01') && statusCall.url.includes('refundIntentId=refund-001'), 'status lookup carries stable identity');
  await rejects(() => adapter.reconcileProviderRefund({ ...statusConfig, capabilityProfile: conformance.createRefundProviderCapabilityProfile({ providerCode: 'mockpay',
    supportsDispatch: true, supportsStatusLookup: false, statusAliases: {} }) },
    { refundIntentId: 'refund-001', idempotencyKey: 'stable-key-01', providerCode: 'mockpay' }), 'REFUND_PROVIDER_STATUS_LOOKUP_NOT_SUPPORTED');
  await rejects(() => adapter.reconcileProviderRefund(statusConfig, { refundIntentId: 'refund-001', idempotencyKey: 'stable-key-01' }), 'REFUND_PROVIDER_CODE_REQUIRED');

  const storageResponse = await fetch(`${base}/storage/presign`);
  const storageBody = await storage.readBoundedStorageJsonObject(storageResponse, 8192);
  check(typeof storageBody.url === 'string' && typeof storageBody.expiresAt === 'string', 'storage presign JSON object accepted');
  await rejects(async () => storage.readBoundedStorageJsonObject(await fetch(`${base}/storage/wrong-content-type`), 8192), 'DISPUTE_EVIDENCE_STORAGE_RESPONSE_CONTENT_TYPE_INVALID');
  await rejects(async () => storage.readBoundedStorageJsonObject(await fetch(`${base}/storage/malformed`), 8192), 'DISPUTE_EVIDENCE_STORAGE_RESPONSE_INVALID_JSON');
  await rejects(async () => storage.readBoundedStorageJsonObject(await fetch(`${base}/storage/oversized`), 8192), 'DISPUTE_EVIDENCE_STORAGE_RESPONSE_TOO_LARGE');
  const objectKey = storage.validateStoredEvidenceObject({ objectKey: 'tenant-1/dispute-1/file.pdf', expectedPrefix: 'tenant-1/dispute-1',
    expectedSha256: 'a'.repeat(64), expectedSizeBytes: 12, sha256: 'a'.repeat(64), sizeBytes: 12 });
  equal(objectKey, 'tenant-1/dispute-1/file.pdf', 'tenant-scoped evidence object accepted');
  for (const badKey of ['tenant-2/dispute-1/file.pdf', 'tenant-1/dispute-1/../secret', 'tenant-1/dispute-1/%2e%2e/secret']) {
    await rejects(() => storage.validateStoredEvidenceObject({ objectKey: badKey, expectedPrefix: 'tenant-1/dispute-1',
      expectedSha256: 'a'.repeat(64), expectedSizeBytes: 12, sha256: 'a'.repeat(64), sizeBytes: 12 }), 'DISPUTE_EVIDENCE_STORAGE_RESPONSE_INVALID');
  }


  const evidenceAdapter = { baseUrl: base, apiToken: token, acceptedStatuses: ['received'], rejectedStatuses: ['declined'],
    pendingStatuses: ['queued'], notFoundStatuses: ['absent'] };
  const evidenceInput = { providerDisputeId: 'accepted', evidence: [{ fileName: 'receipt.pdf', contentType: 'application/pdf',
    sizeBytes: 12, sha256: 'a'.repeat(64), note: 'receipt', downloadUrl: 'https://storage.local/signed/file' }],
    note: 'Evidence for dispute', idempotencyKey: 'evidence-idem-001' };
  let evidenceResult = await evidenceClient.submitEvidenceToProvider(evidenceAdapter, evidenceInput);
  equal(evidenceResult.outcome, 'accepted', 'evidence provider explicit accepted outcome');
  equal(evidenceResult.providerSubmissionId, 'evidence-sub-001', 'evidence provider submission identity');
  const evidenceCall = seen.find(item => item.url === '/disputes/accepted/evidence-submissions');
  equal(evidenceCall.headers['idempotency-key'], 'evidence-idem-001', 'evidence submit idempotency header');
  equal(evidenceCall.headers.authorization, `Bearer ${token}`, 'evidence submit bearer auth');
  for (const [fixture, expected] of [['pending', 'pending'], ['rejected', 'rejected'], ['conflict', 'unknown'],
    ['unknown', 'unknown'], ['malformed', 'unknown'], ['no-id', 'unknown']]) {
    evidenceResult = await evidenceClient.submitEvidenceToProvider(evidenceAdapter, { ...evidenceInput, providerDisputeId: fixture });
    equal(evidenceResult.outcome, expected, `evidence submission ${fixture} result`);
  }
  equal(evidenceResult.reason, 'provider_submission_outcome_unknown', 'missing evidence submission identity remains ambiguous');
  for (const [fixture, expected] of [['status-accepted', 'accepted'], ['status-pending', 'pending'], ['status-rejected', 'rejected']]) {
    const lookup = await evidenceClient.lookupEvidenceSubmissionAtProvider(evidenceAdapter,
      { providerDisputeId: fixture, providerSubmissionId: 'evidence-sub-lookup' });
    equal(lookup.outcome, expected, `evidence reconciliation ${fixture}`);
  }
  await rejects(() => evidenceClient.lookupEvidenceSubmissionAtProvider(evidenceAdapter,
    { providerDisputeId: 'status-mismatch', providerSubmissionId: 'expected-id' }), 'PROVIDER_EVIDENCE_STATUS_IDENTITY_MISMATCH');
  await rejects(() => evidenceClient.lookupEvidenceSubmissionAtProvider(evidenceAdapter,
    { providerDisputeId: 'status-not-found', providerSubmissionId: 'expected-id' }), 'PROVIDER_EVIDENCE_STATUS_NOT_FOUND');
  await rejects(() => evidenceClient.lookupEvidenceSubmissionAtProvider(evidenceAdapter,
    { providerDisputeId: 'status-ambiguous', providerSubmissionId: 'expected-id' }), 'PROVIDER_EVIDENCE_STATUS_TEMPORARILY_UNAVAILABLE');
  await rejects(() => evidenceClient.lookupEvidenceSubmissionAtProvider(evidenceAdapter,
    { providerDisputeId: 'status-unknown', providerSubmissionId: 'expected-id' }), 'PROVIDER_EVIDENCE_STATUS_RESPONSE_INVALID');

  const adapterMap = submission.parseEvidenceSubmissionAdapters(JSON.stringify({ mockpay: { baseUrl: base, apiToken: token,
    acceptedStatuses: ['received'], rejectedStatuses: ['declined'], pendingStatuses: ['queued'], notFoundStatuses: ['absent'] } }), true);
  equal(submission.normalizeEvidenceSubmissionStatus('received', adapterMap.mockpay), 'accepted', 'provider evidence accepted alias');
  equal(submission.normalizeEvidenceSubmissionStatus('queued', adapterMap.mockpay), 'pending', 'provider evidence pending alias');
  equal(submission.normalizeEvidenceSubmissionStatus('absent', adapterMap.mockpay), 'not_found', 'provider evidence not-found alias');
  equal(submission.normalizeEvidenceSubmissionStatus('future_state', adapterMap.mockpay), 'unknown', 'future provider status remains unknown');
  for (const status of [408, 409, 425, 429, 500, 503]) equal(submission.classifyEvidenceSubmissionHttpStatus(status), 'ambiguous', `evidence HTTP ${status} ambiguous`);
  equal(submission.classifyEvidenceSubmissionHttpStatus(422), 'rejected', 'definitive evidence 422 rejection');

  console.log(`refund-provider-http-integration-probe: ${checks}/${checks} assertions passed`);
} finally {
  await new Promise(resolve => server.close(resolve));
  rmSync(temp, { recursive: true, force: true });
}
