export function canQueueRepairOutcomeFollowup({ outcome, existingActiveRequest = false, schedulerEnabled = true }) {
  if (!['verified', 'partial', 'failed'].includes(outcome)) throw new Error('INVALID_REPAIR_OUTCOME');
  if (outcome === 'verified') return { allowed: false, reason: 'verified_outcome_needs_no_followup' };
  if (!schedulerEnabled) return { allowed: false, reason: 'scheduler_disabled' };
  if (existingActiveRequest) return { allowed: false, reason: 'followup_already_queued' };
  return { allowed: true, reason: 'followup_queueable' };
}
export function transitionFollowupQueue(status, event) {
  const transitions = {
    queued: { start: 'processing', cancel: 'cancelled' },
    processing: { complete: 'completed', fail: 'failed' },
    completed: {}, failed: {}, cancelled: {},
  };
  const next = transitions[status]?.[event];
  if (!next) throw new Error('INVALID_FOLLOWUP_QUEUE_TRANSITION');
  return next;
}
export function canCloseDiscrepancyCase({ status, note }) {
  if (status !== 'open') return { allowed: false, reason: 'case_not_open' };
  if (typeof note !== 'string' || note.trim().length < 8 || note.trim().length > 500) {
    return { allowed: false, reason: 'closure_evidence_required' };
  }
  return { allowed: true, reason: 'closure_authorized' };
}
export function discrepancyCaseCounts(metrics = {}) {
  const values = {
    missing: Number(metrics.residualMissingCount ?? 0),
    drifted: Number(metrics.residualDriftedCount ?? 0),
    orphaned: Number(metrics.residualOrphanCount ?? 0),
    identity_collision: Number(metrics.residualIdentityCollisionCount ?? 0),
  };
  if (Object.values(values).some(v => !Number.isSafeInteger(v) || v < 0)) throw new Error('INVALID_DISCREPANCY_COUNTS');
  return Object.entries(values).filter(([, count]) => count > 0).map(([type, count]) => ({ type, count }));
}
