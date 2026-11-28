const OUTCOMES = new Set(['in_progress','recovered','verified','exhausted','reopened']);

export function normalizeRecoveryProgressCycleOutcome(events, { reopenedAt = null } = {}) {
  const ordered = [...events].sort((a,b) => new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime());
  let outcome = 'in_progress';
  let recoveredAt = null;
  let verifiedAt = null;
  let exhaustedAt = null;
  let reopenedAtResult = reopenedAt;
  for (const event of ordered) {
    if (event.eventType === 'recovery_completed') {
      recoveredAt ??= event.occurredAt;
      if (outcome !== 'verified') outcome = 'recovered';
    } else if (event.eventType === 'recovery_closure_verified') {
      verifiedAt ??= event.occurredAt;
      outcome = 'verified';
    } else if (event.eventType === 'recovery_progress_escalation_exhausted' && outcome === 'in_progress') {
      exhaustedAt ??= event.occurredAt;
      outcome = 'exhausted';
    }
  }
  if (reopenedAtResult && outcome === 'recovered' && !verifiedAt) outcome = 'reopened';
  return { outcome, recoveredAt, verifiedAt, exhaustedAt, reopenedAt: reopenedAtResult };
}

export function summarizeRecoveryProgressCycleOutcomes(cycles) {
  const summary = Object.fromEntries([...OUTCOMES].map(outcome => [outcome, 0]));
  const recoveryMinutes = [];
  const verifiedMinutes = [];
  for (const cycle of cycles) {
    if (!OUTCOMES.has(cycle.outcome)) throw new Error('INVALID_RECOVERY_PROGRESS_CYCLE_OUTCOME');
    summary[cycle.outcome] += 1;
    if (cycle.recoveredAt) recoveryMinutes.push(Math.max(0,(new Date(cycle.recoveredAt)-new Date(cycle.startedAt))/60000));
    if (cycle.verifiedAt) verifiedMinutes.push(Math.max(0,(new Date(cycle.verifiedAt)-new Date(cycle.startedAt))/60000));
  }
  const percentile = (values,p) => {
    if (!values.length) return null;
    const sorted=[...values].sort((a,b)=>a-b);
    const position=(sorted.length-1)*p;
    const lower=Math.floor(position),upper=Math.ceil(position);
    return sorted[lower]+(sorted[upper]-sorted[lower])*(position-lower);
  };
  return {
    ...summary,
    totalCycles: cycles.length,
    recoveredOrVerified: summary.recovered + summary.verified,
    timeToRecoveryP50Minutes: percentile(recoveryMinutes,.5),
    timeToRecoveryP95Minutes: percentile(recoveryMinutes,.95),
    timeToVerifiedClosureP50Minutes: percentile(verifiedMinutes,.5),
    timeToVerifiedClosureP95Minutes: percentile(verifiedMinutes,.95),
  };
}

export function groupRecoveryProgressCycleOutcomesBySeverity(cycles) {
  const groups = new Map();
  for (const cycle of cycles) {
    const severity = cycle.severity;
    if (!['warning','critical'].includes(severity)) throw new Error('INVALID_RECOVERY_PROGRESS_CYCLE_SEVERITY');
    const bucket = groups.get(severity) ?? [];
    bucket.push(cycle);
    groups.set(severity,bucket);
  }
  return [...groups.entries()].map(([severity,items])=>({severity,...summarizeRecoveryProgressCycleOutcomes(items)}));
}
