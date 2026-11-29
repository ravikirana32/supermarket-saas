# P235 Implementation Checklist

- [x] Add read-only GitHub Actions run/job collector.
- [x] Classify runner allocation failures separately from executed step failures.
- [x] Detect queue stalls using a configurable bounded threshold.
- [x] Bound lookback and API concurrency.
- [x] Exclude tokens, runner names/labels and environment values from reports.
- [x] Add deterministic mocked-API and classification tests.
- [x] Add local Mac execution runbook.
- [x] Wire non-blocking diagnostics and artifact upload into quality workflow.
- [ ] Execute P235 tests on an available Node 22 runtime.
- [ ] Run collector with authorized Actions read token and attach current job-level report.
- [ ] Resolve external runner allocation cause and execute the full quality workflow.
- [ ] Update P230 release evidence only after actual runtime checks pass.
