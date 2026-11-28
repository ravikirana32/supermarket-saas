export type CoverageFindingType = 'upcoming_gap' | 'uncovered_alert' | 'owner_after_shift' | 'operator_overlap';
export type CoverageFinding = { type: CoverageFindingType; severity: 'warning' | 'critical'; key: string };
/** Stable, tenant-scoped finding identities make repeated reconciliation idempotent. */
export function coverageFindingKey(type: CoverageFindingType, id: string, suffix = ''): string {
  const safe = (value: string) => value.trim().replace(/[^a-zA-Z0-9:_-]/g, '').slice(0, 120);
  return `${type}:${safe(id)}${suffix ? `:${safe(suffix)}` : ''}`.slice(0, 220);
}
export function shouldResolveFinding(existingKey: string, activeKeys: ReadonlySet<string>): boolean {
  return !activeKeys.has(existingKey);
}
export function operatorWorkload(openAlerts: number, capacity: number): { openAlerts: number; capacity: number; utilizationPercent: number; overloaded: boolean } {
  const safeOpen = Math.max(0, Math.trunc(openAlerts));
  const safeCapacity = Math.max(0, Math.trunc(capacity));
  return { openAlerts: safeOpen, capacity: safeCapacity, utilizationPercent: safeCapacity ? Math.round(safeOpen / safeCapacity * 100) : safeOpen ? 100 : 0, overloaded: safeCapacity > 0 && safeOpen > safeCapacity };
}
