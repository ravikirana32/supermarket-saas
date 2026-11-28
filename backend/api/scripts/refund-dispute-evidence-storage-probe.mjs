import assert from 'node:assert/strict';
import { readBoundedStorageJsonObject, validateStoredEvidenceObject } from '../src/billing/refund-dispute-evidence-storage-contract.ts';

let checks = 0;
const ok = (condition, label) => { assert.equal(Boolean(condition), true, label); checks++; };
const rejects = async (promise, code) => {
  await assert.rejects(promise, error => error?.message === code, code);
  checks++;
};
const prefix = 'tenants/t1/refund-disputes/d1';
const sha = 'a'.repeat(64);

const parsed = await readBoundedStorageJsonObject(new Response(JSON.stringify({ objectKey: `${prefix}/f.pdf`, sha256: sha, sizeBytes: 9 }), {
  headers: { 'content-type': 'application/json; charset=utf-8' }
}));
ok(parsed.sizeBytes === 9, 'valid bounded JSON object');
ok(validateStoredEvidenceObject({ objectKey: parsed.objectKey, expectedPrefix: prefix, expectedSha256: sha,
  expectedSizeBytes: 9, sha256: parsed.sha256, sizeBytes: parsed.sizeBytes }) === `${prefix}/f.pdf`, 'valid tenant scoped object');

await rejects(readBoundedStorageJsonObject(new Response('{}', { headers: { 'content-type': 'text/plain' } })), 'DISPUTE_EVIDENCE_STORAGE_RESPONSE_CONTENT_TYPE_INVALID');
await rejects(readBoundedStorageJsonObject(new Response('[]', { headers: { 'content-type': 'application/json' } })), 'DISPUTE_EVIDENCE_STORAGE_RESPONSE_INVALID');
await rejects(readBoundedStorageJsonObject(new Response('{bad', { headers: { 'content-type': 'application/json' } })), 'DISPUTE_EVIDENCE_STORAGE_RESPONSE_INVALID_JSON');
await rejects(readBoundedStorageJsonObject(new Response(new Uint8Array([0xff]), { headers: { 'content-type': 'application/json' } })), 'DISPUTE_EVIDENCE_STORAGE_RESPONSE_INVALID_UTF8');
await rejects(readBoundedStorageJsonObject(new Response('x'.repeat(1025), { headers: { 'content-type': 'application/json' } }), 1024), 'DISPUTE_EVIDENCE_STORAGE_RESPONSE_TOO_LARGE');
await rejects(readBoundedStorageJsonObject(new Response('{}', { headers: { 'content-type': 'application/json', 'content-length': '2048' } }), 1024), 'DISPUTE_EVIDENCE_STORAGE_RESPONSE_TOO_LARGE');

for (const key of [`${prefix}/../x`, `${prefix}/%2e%2e/x`, `${prefix}/%2fx`, `${prefix}/a\\b`, `tenants/t2/refund-disputes/d1/f.pdf`]) {
  await rejects(Promise.resolve().then(() => validateStoredEvidenceObject({ objectKey: key, expectedPrefix: prefix,
    expectedSha256: sha, expectedSizeBytes: 9, sha256: sha, sizeBytes: 9 })), 'DISPUTE_EVIDENCE_STORAGE_RESPONSE_INVALID');
}
await rejects(Promise.resolve().then(() => validateStoredEvidenceObject({ objectKey: `${prefix}/f`, expectedPrefix: prefix,
  expectedSha256: sha, expectedSizeBytes: 9, sha256: 'b'.repeat(64), sizeBytes: 9 })), 'DISPUTE_EVIDENCE_STORAGE_RESPONSE_INVALID');
await rejects(Promise.resolve().then(() => validateStoredEvidenceObject({ objectKey: `${prefix}/f`, expectedPrefix: prefix,
  expectedSha256: sha, expectedSizeBytes: 9, sha256: sha, sizeBytes: '9' })), 'DISPUTE_EVIDENCE_STORAGE_RESPONSE_INVALID');

console.log(`Refund dispute evidence storage probe: ${checks} assertions PASS`);
