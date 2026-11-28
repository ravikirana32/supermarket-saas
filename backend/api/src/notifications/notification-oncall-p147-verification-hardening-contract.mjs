import { createHash } from 'node:crypto';

export function normalizeVerificationMetrics(metrics = {}) {
  const keys = ['missing','drifted','orphaned','identityCollisions','repaired'];
  const normalized = {};
  for (const key of keys) {
    const value = Number(metrics[key] ?? 0);
    if (!Number.isSafeInteger(value) || value < 0) throw new Error(`INVALID_VERIFICATION_METRIC:${key}`);
    normalized[key] = value;
  }
  return normalized;
}
export function stableVerificationEvidence(metrics = {}) {
  const normalized = normalizeVerificationMetrics(metrics);
  const evidence = {
    event: String(metrics.event ?? ''),
    runId: String(metrics.runId ?? ''),
    ...normalized,
  };
  return { evidence, sha256: createHash('sha256').update(JSON.stringify(evidence)).digest('hex') };
}
export function compareVerificationEvidence({ storedMetrics = {}, observedMetrics = {} }) {
  let stored, observed;
  try {
    stored = stableVerificationEvidence(storedMetrics);
    observed = stableVerificationEvidence(observedMetrics);
  } catch (error) {
    return { consistent: false, reason: 'invalid_metrics', errorCode: error.message };
  }
  if (stored.sha256 !== observed.sha256) return { consistent: false, reason: 'evidence_digest_mismatch', storedDigest: stored.sha256, observedDigest: observed.sha256 };
  return { consistent: true, reason: 'evidence_matches', evidenceSha256: stored.sha256 };
}
export function canRequestVerificationRetry({ status, activeAttempt = false, schedulerEnabled = true }) {
  if (!['failed','interrupted'].includes(status)) return { allowed: false, reason: 'attempt_not_retryable' };
  if (activeAttempt) return { allowed: false, reason: 'verification_already_running' };
  if (!schedulerEnabled) return { allowed: false, reason: 'scheduler_disabled' };
  return { allowed: true, reason: 'retry_allowed' };
}
export function nextVerificationAttemptNumber(attempts = []) {
  const numbers = attempts.map(item => Number(item.attemptNumber ?? item.attempt_number ?? 0));
  if (numbers.some(n => !Number.isSafeInteger(n) || n < 0)) throw new Error('INVALID_ATTEMPT_HISTORY');
  return Math.max(0, ...numbers) + 1;
}
