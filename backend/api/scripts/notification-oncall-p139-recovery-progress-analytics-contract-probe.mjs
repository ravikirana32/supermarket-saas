import { isValidRecoveryProgressAnalyticsRange, summarizeRecoveryProgressDurations } from '../src/notifications/notification-oncall-recovery-progress-analytics-contract.mjs';
const rows=[{severity:'warning',count:1,durationMinutes:5},{severity:'warning',count:1,durationMinutes:10},{severity:'warning',count:1,durationMinutes:20},{severity:'critical',count:1,durationMinutes:2},{severity:'critical',count:1,durationMinutes:4},{severity:'critical',count:1,durationMinutes:null}];
const summary=summarizeRecoveryProgressDurations(rows);
const checks=[
 ['accepts ordered ISO date range',isValidRecoveryProgressAnalyticsRange('2026-01-01','2026-01-31')],
 ['rejects reversed date range',!isValidRecoveryProgressAnalyticsRange('2026-02-01','2026-01-01')],
 ['rejects malformed date',!isValidRecoveryProgressAnalyticsRange('2026-1-01','2026-01-31')],
 ['rejects invalid calendar date',!isValidRecoveryProgressAnalyticsRange('2026-02-30','2026-03-01')],
 ['accepts exactly 366 inclusive calendar days',isValidRecoveryProgressAnalyticsRange('2026-01-01','2027-01-01')],
 ['rejects 367 inclusive calendar days',!isValidRecoveryProgressAnalyticsRange('2026-01-01','2027-01-02')],
 ['warning sample count excludes null',summary.warning.samples===3],
 ['warning P50 is deterministic',summary.warning.p50Minutes===10],
 ['warning P95 uses nearest-rank',summary.warning.p95Minutes===20],
 ['critical sample count excludes null',summary.critical.samples===2],
 ['critical P50 is deterministic',summary.critical.p50Minutes===2],
 ['critical P95 is deterministic',summary.critical.p95Minutes===4],
 ['empty sample returns null percentiles',summarizeRecoveryProgressDurations([]).warning.p50Minutes===null],
 ['negative durations are clamped to zero',summarizeRecoveryProgressDurations([{severity:'warning',count:1,durationMinutes:-4}]).warning.p50Minutes===0]
];
for(const [name,ok] of checks)console.log(`${ok?'PASS':'FAIL'} ${name}`);
if(checks.some(([,ok])=>!ok))process.exit(1);
console.log(`P139 recovery progress analytics contract: ${checks.length}/${checks.length} PASS`);
