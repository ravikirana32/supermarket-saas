/** Deterministic, read-only KPI helpers for tenant handover analytics. */
export function percentage(numerator: number, denominator: number): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return 0;
  const bounded = Math.min(Math.max(numerator, 0), denominator);
  return Math.round((bounded / denominator) * 10_000) / 100;
}

export function buildHandoverAnalyticsRates(input: {
  totalHandovers: number;
  responded: number;
  accepted: number;
  acceptedWithinSla: number;
}) {
  const total = Math.max(0, Number(input.totalHandovers) || 0);
  const responded = Math.max(0, Number(input.responded) || 0);
  const accepted = Math.max(0, Number(input.accepted) || 0);
  const withinSla = Math.max(0, Number(input.acceptedWithinSla) || 0);
  return {
    responseRate: percentage(Math.min(responded, total), total),
    acceptedSlaRate: percentage(Math.min(withinSla, accepted), accepted),
  };
}

export function isValidHandoverAnalyticsRange(fromDate?: string, toDate?: string): boolean {
  const valid = (value?: string) => value === undefined || (/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value);
  if (!valid(fromDate) || !valid(toDate) || Boolean(fromDate) !== Boolean(toDate)) return false;
  if (fromDate && toDate) {
    const start = Date.parse(`${fromDate}T00:00:00Z`);
    const end = Date.parse(`${toDate}T00:00:00Z`);
    if (start > end || end - start > 365 * 86400000) return false;
  }
  return true;
}
