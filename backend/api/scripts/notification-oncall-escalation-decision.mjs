/** Deterministic pure decisions shared by the incident escalation worker and probes. */
export function isEscalationLimitReached(escalationCount, maxEscalations) {
  const count = Number(escalationCount);
  const maximum = Number(maxEscalations);
  return Number.isFinite(count) && Number.isFinite(maximum) && count >= maximum;
}

export function orderedEligibleCandidates(configuredResponders, attemptedResponders = new Set(), currentOwner = null) {
  const attempted = new Set([...attemptedResponders].map(String));
  if (currentOwner) attempted.add(String(currentOwner));
  const seen = new Set();
  return configuredResponders.filter(Boolean).map(String).filter(id => {
    if (seen.has(id) || attempted.has(id)) return false;
    seen.add(id);
    return true;
  });
}
