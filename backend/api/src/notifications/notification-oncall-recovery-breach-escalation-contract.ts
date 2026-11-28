export type BreachEscalationLevel = 0 | 1 | 2;
export type BreachEscalationStatus = 'pending' | 'acknowledged' | 'rejected' | 'unassigned';
export function nextBreachEscalationLevel(level: number, rejected: boolean, elapsedMinutes: number, levelOneAfterMinutes: number, levelTwoAfterMinutes: number): BreachEscalationLevel | null {
  if (![level, elapsedMinutes, levelOneAfterMinutes, levelTwoAfterMinutes].every(Number.isFinite) || !Number.isInteger(level) || level < 0 || level > 2 || elapsedMinutes < 0 || levelOneAfterMinutes < 5 || levelTwoAfterMinutes <= levelOneAfterMinutes) throw new Error('INVALID_BREACH_ESCALATION_INPUT');
  if (level === 0 && elapsedMinutes >= levelOneAfterMinutes) return 1;
  if (level === 1 && (rejected || elapsedMinutes >= levelTwoAfterMinutes)) return 2;
  return null;
}
export function breachEscalationEventKey(basisAt: Date | string, level: 1 | 2, action: 'escalated' | 'acknowledged' | 'rejected' | 'unassigned'): string {
  const date = new Date(basisAt);
  if (!Number.isFinite(date.getTime())) throw new Error('INVALID_BREACH_ESCALATION_BASIS');
  return `recovery-breach-${action}:${date.toISOString().replace(/[-:.TZ]/g, '')}:L${level}`;
}
