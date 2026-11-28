export type CapacityCandidate = { userId: string; source: 'primary' | 'backup'; openAlerts: number; capacity: number; eligible?: boolean };

export function operatorCapacity(openAlerts: number, capacity: number) {
  const open = Math.max(0, Number.isFinite(openAlerts) ? Math.floor(openAlerts) : 0);
  const cap = Math.max(1, Math.min(100, Number.isFinite(capacity) ? Math.floor(capacity) : 5));
  return { openAlerts: open, capacity: cap, utilizationPercent: Math.round(open / cap * 10000) / 100, availableSlots: Math.max(0, cap - open), overloaded: open >= cap };
}

/**
 * Select from a snapshot of eligible operators. Always score the normalized values
 * used by the capacity gate: raw zero/negative/non-finite capacities must never
 * influence ordering differently from the effective capacity policy.
 */
export function selectCapacityAwareOperator(candidates: CapacityCandidate[]) {
  return candidates
    .filter(c => c.eligible !== false && typeof c.userId === 'string' && c.userId.trim().length > 0)
    .map(candidate => ({ candidate, load: operatorCapacity(candidate.openAlerts, candidate.capacity) }))
    .filter(({ load }) => load.availableSlots > 0)
    .sort((a, b) =>
      (a.load.openAlerts / a.load.capacity) - (b.load.openAlerts / b.load.capacity) ||
      a.load.openAlerts - b.load.openAlerts ||
      (a.candidate.source === b.candidate.source ? 0 : a.candidate.source === 'primary' ? -1 : 1) ||
      a.candidate.userId.localeCompare(b.candidate.userId)
    )[0]?.candidate ?? null;
}
