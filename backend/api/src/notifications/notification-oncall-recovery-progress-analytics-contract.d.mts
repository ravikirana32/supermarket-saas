export type RecoveryProgressMetric = {
  severity: 'warning' | 'critical';
  count: number;
  durationMinutes: number | null;
};
export function isValidRecoveryProgressAnalyticsRange(fromDate: string, toDate: string): boolean;
export function summarizeRecoveryProgressDurations(rows: RecoveryProgressMetric[]): {
  warning: { samples: number; p50Minutes: number | null; p95Minutes: number | null };
  critical: { samples: number; p50Minutes: number | null; p95Minutes: number | null };
};
