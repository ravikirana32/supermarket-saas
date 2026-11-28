export type OnCallCandidate = { userId: string; active: boolean; authorized: boolean };
export type OnCallCoverage = { primary: OnCallCandidate; backup?: OnCallCandidate | null };
/** Select the primary operator when active and authorized; otherwise use the eligible backup. */
export function selectOnCallOperator(coverage: OnCallCoverage | null | undefined): { userId: string; source: 'primary' | 'backup' } | null {
  if (!coverage) return null;
  if (coverage.primary.active && coverage.primary.authorized) return { userId: coverage.primary.userId, source: 'primary' };
  if (coverage.backup?.active && coverage.backup.authorized) return { userId: coverage.backup.userId, source: 'backup' };
  return null;
}
export function isValidCoverageWindow(startsAt: string, endsAt: string, timezone: string): boolean {
  const start = Date.parse(startsAt), end = Date.parse(endsAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return false;
  try { new Intl.DateTimeFormat('en', { timeZone: timezone }).format(new Date(start)); return true; }
  catch { return false; }
}
