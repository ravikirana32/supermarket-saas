import { createHash } from 'node:crypto';
const int = (value, fallback, min, max) => {
  const n = Number(value ?? fallback);
  if (!Number.isInteger(n) || n < min || n > max) throw new Error('INVALID_RECONCILIATION_OPERATIONS_POLICY');
  return n;
};
export function normalizeCycleReconciliationOperationsPolicy(input = {}) {
  const intervalMinutes = int(input.intervalMinutes, 15, 5, 1440);
  const staleRunMinutes = int(input.staleRunMinutes, 60, 10, 10080);
  const warningIssueThreshold = int(input.warningIssueThreshold, 1, 1, 100000);
  const criticalIssueThreshold = int(input.criticalIssueThreshold, 50, 1, 100000);
  if (criticalIssueThreshold < warningIssueThreshold) throw new Error('INVALID_RECONCILIATION_OPERATIONS_POLICY');
  const mode = input.mode ?? 'dry_run';
  if (!['dry_run', 'apply'].includes(mode)) throw new Error('INVALID_RECONCILIATION_OPERATIONS_POLICY');
  const applyEnabled = input.applyEnabled === true;
  if (applyEnabled && mode !== 'apply') throw new Error('INVALID_RECONCILIATION_OPERATIONS_POLICY');
  return { enabled: input.enabled !== false, intervalMinutes, mode, applyEnabled, staleRunMinutes, warningIssueThreshold, criticalIssueThreshold, requireTwoPersonApproval: input.requireTwoPersonApproval !== false };
}
export function shouldRunCycleReconciliation({ enabled, lastStartedAt, now, intervalMinutes }) {
  if (!enabled) return { run: false, reason: 'disabled' };
  if (!lastStartedAt) return { run: true, reason: 'first_run' };
  const elapsed = new Date(now).getTime() - new Date(lastStartedAt).getTime();
  if (!Number.isFinite(elapsed) || elapsed < 0) throw new Error('INVALID_RECONCILIATION_CLOCK');
  return elapsed >= intervalMinutes * 60_000 ? { run: true, reason: 'interval_elapsed' } : { run: false, reason: 'interval_not_elapsed' };
}
export function selectCycleReconciliationMode(policy, environmentAllowsApply) {
  const normalized = normalizeCycleReconciliationOperationsPolicy(policy);
  return normalized.mode === 'apply' && normalized.applyEnabled && environmentAllowsApply === true ? 'apply' : 'dry_run';
}
export function classifyCycleReconciliationHealth(metrics, policy) {
  const p = normalizeCycleReconciliationOperationsPolicy(policy);
  const issues = Number(metrics?.missing ?? 0) + Number(metrics?.drifted ?? 0) + Number(metrics?.orphaned ?? 0) + Number(metrics?.identityCollisions ?? 0);
  if (!Number.isFinite(issues) || issues < 0) throw new Error('INVALID_RECONCILIATION_METRICS');
  if (Number(metrics?.identityCollisions ?? 0) > 0 || issues >= p.criticalIssueThreshold) return 'critical';
  if (issues >= p.warningIssueThreshold) return 'warning';
  return 'healthy';
}
export function isCycleReconciliationRunStale(startedAt, now, staleRunMinutes) {
  const age = new Date(now).getTime() - new Date(startedAt).getTime();
  if (!Number.isFinite(age) || age < 0) throw new Error('INVALID_RECONCILIATION_CLOCK');
  return age >= int(staleRunMinutes, 60, 10, 10080) * 60_000;
}

const fingerprintFields = ['checked','consistent','detected','missing','drifted','orphaned','identityCollisions','skippedLocked','nextFindingId','summary'];
export function cycleReconciliationFindingsSnapshot(metrics = {}) {
  const snapshot = {};
  for (const key of fingerprintFields) snapshot[key] = metrics[key] ?? (key === 'nextFindingId' ? null : key === 'summary' ? {} : 0);
  return snapshot;
}
export function cycleReconciliationExpectedRepairCount(metrics = {}) {
  const missing = Number(metrics.missing ?? 0);
  const drifted = Number(metrics.drifted ?? 0);
  if (!Number.isSafeInteger(missing) || !Number.isSafeInteger(drifted) || missing < 0 || drifted < 0) throw new Error('INVALID_RECONCILIATION_METRICS');
  return missing + drifted;
}
export function canApproveCycleReconciliationApply({ requestedBy, approverId, status, expiresAt, now, policyVersion, currentPolicyVersion, requireTwoPersonApproval = true }) {
  if (status !== 'pending' || !requestedBy || !approverId || (requireTwoPersonApproval && requestedBy === approverId)) return { allowed: false, reason: 'two_person_approval_required' };
  const expiry = new Date(expiresAt).getTime(); const clock = new Date(now).getTime();
  if (!Number.isFinite(expiry) || !Number.isFinite(clock) || expiry <= clock) return { allowed: false, reason: 'approval_expired' };
  if (Number(policyVersion) !== Number(currentPolicyVersion)) return { allowed: false, reason: 'policy_version_changed' };
  return { allowed: true, reason: 'approved' };
}
export function canApplyCycleReconciliation({ policyMode, policyApplyEnabled, environmentAllowsApply, approvalStatus, approvalPolicyVersion, currentPolicyVersion, expectedRepairCount, actualRepairCount, expectedFingerprint, actualFingerprint }) {
  if (policyMode !== 'apply' || policyApplyEnabled !== true || environmentAllowsApply !== true) return { allowed: false, reason: 'apply_gate_closed' };
  if (approvalStatus !== 'approved' || Number(approvalPolicyVersion) !== Number(currentPolicyVersion)) return { allowed: false, reason: 'approval_missing_or_stale' };
  if (Number(expectedRepairCount) !== Number(actualRepairCount) || expectedFingerprint !== actualFingerprint) return { allowed: false, reason: 'findings_changed' };
  return { allowed: true, reason: 'approved_findings_match' };
}
export function fingerprintCycleReconciliationFindings(metrics = {}) {
  const stable = value => Array.isArray(value) ? value.map(stable) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])])) : value;
  return createHash('md5').update(JSON.stringify(stable(cycleReconciliationFindingsSnapshot(metrics)))).digest('hex');
}

export function classifyCycleReconciliationRepairOutcome({
  approvedRepairCount,
  repairedCount,
  postVerificationSucceeded,
  residualMissingCount = 0,
  residualDriftedCount = 0,
  residualOrphanCount = 0,
  residualIdentityCollisionCount = 0,
}) {
  const values = [approvedRepairCount, repairedCount, residualMissingCount, residualDriftedCount, residualOrphanCount, residualIdentityCollisionCount].map(Number);
  if (values.some(value => !Number.isSafeInteger(value) || value < 0) || values[0] < 1) {
    throw new Error('INVALID_RECONCILIATION_REPAIR_OUTCOME');
  }
  if (postVerificationSucceeded !== true) return { outcome: 'failed', reason: 'post_verification_failed' };
  const [approved, repaired, missing, drifted, orphaned, collisions] = values;
  if (approved === repaired && missing === 0 && drifted === 0 && orphaned === 0 && collisions === 0) {
    return { outcome: 'verified', reason: 'all_repairs_verified' };
  }
  return {
    outcome: 'partial',
    reason: approved !== repaired ? 'repair_count_mismatch'
      : missing + drifted > 0 ? 'projection_drift_remains'
        : orphaned + collisions > 0 ? 'manual_review_items_remain' : 'repair_outcome_incomplete',
  };
}
