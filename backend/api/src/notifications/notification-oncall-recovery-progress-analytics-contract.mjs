export function isValidRecoveryProgressAnalyticsRange(fromDate, toDate) {
  const from = Date.parse(`${fromDate}T00:00:00.000Z`);
  const to = Date.parse(`${toDate}T00:00:00.000Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(fromDate) && /^\d{4}-\d{2}-\d{2}$/.test(toDate)
    && Number.isFinite(from) && Number.isFinite(to)
    && new Date(from).toISOString().slice(0, 10) === fromDate
    && new Date(to).toISOString().slice(0, 10) === toDate
    && from <= to && to - from < 366 * 86400000;
}

function percentile(values, fraction) {
  if (!values.length) return null;
  const sorted = [...values].filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const index = Math.max(0, Math.ceil(fraction * sorted.length) - 1);
  return Math.round(sorted[index] * 100) / 100;
}

export function summarizeRecoveryProgressDurations(rows) {
  const bySeverity = severity => {
    const values = rows.filter(row => row.severity === severity && row.durationMinutes !== null)
      .map(row => Math.max(0, Number(row.durationMinutes)));
    return { samples: values.length, p50Minutes: percentile(values, 0.5), p95Minutes: percentile(values, 0.95) };
  };
  return { warning: bySeverity('warning'), critical: bySeverity('critical') };
}
