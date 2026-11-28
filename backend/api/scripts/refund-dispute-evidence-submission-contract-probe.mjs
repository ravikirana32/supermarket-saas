import assert from 'node:assert/strict';
import {
  classifyEvidenceSubmissionHttpStatus,
  isValidProviderSubmissionId,
  normalizeEvidenceSubmissionStatus,
  parseEvidenceSubmissionAdapters
} from '../src/billing/refund-dispute-evidence-submission-contract.ts';

const token = 'x'.repeat(32);
const adapters = parseEvidenceSubmissionAdapters(JSON.stringify({
  stripe: { baseUrl: 'https://api.example.test/v1', apiToken: token,
    acceptedStatuses: ['succeeded'], rejectedStatuses: ['declined'], pendingStatuses: ['in_review'], notFoundStatuses: ['missing'] }
}), false);
const profile = adapters.stripe;
assert.equal(normalizeEvidenceSubmissionStatus('SUCCEEDED', profile), 'accepted');
assert.equal(normalizeEvidenceSubmissionStatus('declined', profile), 'rejected');
assert.equal(normalizeEvidenceSubmissionStatus('in_review', profile), 'pending');
assert.equal(normalizeEvidenceSubmissionStatus('missing', profile), 'not_found');
assert.equal(normalizeEvidenceSubmissionStatus('future_state', profile), 'unknown');
assert.equal(normalizeEvidenceSubmissionStatus(undefined, profile), 'unknown');
assert.equal(classifyEvidenceSubmissionHttpStatus(200), 'accepted');
assert.equal(classifyEvidenceSubmissionHttpStatus(400), 'rejected');
for (const status of [408, 409, 425, 429, 500, 503, 302, 199]) assert.equal(classifyEvidenceSubmissionHttpStatus(status), 'ambiguous');
assert.equal(isValidProviderSubmissionId('sub_123'), true);
for (const id of ['', ' x', 'x\ny', 'x'.repeat(181), 123]) assert.equal(isValidProviderSubmissionId(id), false);
assert.throws(() => parseEvidenceSubmissionAdapters('{bad', false));
assert.throws(() => parseEvidenceSubmissionAdapters(JSON.stringify({ Stripe: { baseUrl: 'https://api.example.test', apiToken: token } }), false));
assert.throws(() => parseEvidenceSubmissionAdapters(JSON.stringify({ stripe: { baseUrl: 'https://u:p@api.example.test', apiToken: token } }), false));
assert.throws(() => parseEvidenceSubmissionAdapters(JSON.stringify({ stripe: { baseUrl: 'http://api.example.test', apiToken: token } }), false));
assert.throws(() => parseEvidenceSubmissionAdapters(JSON.stringify({ stripe: { baseUrl: 'https://api.example.test', apiToken: token, extra: true } }), false));
assert.throws(() => parseEvidenceSubmissionAdapters(JSON.stringify({ stripe: { baseUrl: 'https://api.example.test', apiToken: token,
  acceptedStatuses: ['same'], rejectedStatuses: ['same'] } }), false));
assert.equal(parseEvidenceSubmissionAdapters(JSON.stringify({ local: { baseUrl: 'http://[::1]:8080', apiToken: token } }), true).local.baseUrl, 'http://[::1]:8080');
console.log('Refund dispute evidence submission contract probe: 33 assertions PASS');
