export type RecoverySlaSeverity = 'warning' | 'critical';
export interface RecoverySlaThresholds { warningAfterMinutes: number; staleAfterMinutes: number }
export function recoverySlaState(ageMinutes: number, thresholds: RecoverySlaThresholds): 'within_sla' | 'warning' | 'breached' {
  if (!Number.isFinite(ageMinutes) || ageMinutes < 0) throw new Error('INVALID_RECOVERY_AGE');
  if (!Number.isInteger(thresholds.warningAfterMinutes) || !Number.isInteger(thresholds.staleAfterMinutes) || thresholds.warningAfterMinutes < 5 || thresholds.staleAfterMinutes <= thresholds.warningAfterMinutes) throw new Error('INVALID_RECOVERY_THRESHOLDS');
  if (ageMinutes >= thresholds.staleAfterMinutes) return 'breached';
  if (ageMinutes >= thresholds.warningAfterMinutes) return 'warning';
  return 'within_sla';
}
export function recoverySlaEventKey(kind: 'warning' | 'breached', basisAt: Date | string): string {
  const date = new Date(basisAt);
  if (!Number.isFinite(date.getTime())) throw new Error('INVALID_RECOVERY_SLA_BASIS');
  return `recovery-sla-${kind}:${date.toISOString().replace(/[-:.TZ]/g, '')}`;
}
