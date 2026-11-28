# P172 Implementation Checklist

- [x] Verify P171 archive and SHA-256.
- [x] Add read-only PostgreSQL readiness audit.
- [x] Validate local/test database and API targets.
- [x] Compare exact repository migration ledger and checksums.
- [x] Detect missing, unknown and changed migration records.
- [x] Verify evidence-provider governance, approval and audit tables.
- [x] Check API liveness.
- [x] Check Node, pnpm, psql and app dependencies.
- [x] Write sanitized owner-only evidence.
- [x] Add contract unit tests and source verifier.
- [x] Add package scripts, runbook and phase detail.
- [x] P172 source verifier: 13/13 PASS.
- [x] P172 contract tests: 6/6 PASS.
- [x] Execute explicit audit; result BLOCKED with no DB/API secrets available.
- [ ] Supply disposable PostgreSQL and API environment and obtain READY result.
- [ ] Execute P168/P169 runtime suites and reconcile gaps.
