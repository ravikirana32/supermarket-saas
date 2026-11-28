# P131 Implementation Checklist — GR-07

- [x] Preserve P130 cumulative baseline and prior phase work.
- [x] Extract deterministic escalation decision helpers.
- [x] Process due incidents after maximum escalation count is exhausted.
- [x] Record idempotent uncovered evidence for maximum-count exhaustion.
- [x] Stabilize responder rejection event identity.
- [x] Enforce policy-required on-call schedule eligibility for manual assignment.
- [x] Add P131 pure decision contract probe.
- [x] Add P131 source integration verifier and package commands.
- [x] Update P130 historical contract to use the extracted helper.
- [x] Update operator runbook and P131 phase documentation.
- [x] Run P114–P130 regression probes and P131 contracts.
- [x] Run Node syntax, TypeScript/TSX transpilation, package JSON, release preflight and documentation checks.
- [ ] Apply/rollback migrations against PostgreSQL (final local validation).
- [ ] Run real multi-worker, schedule-boundary, MFA/permission and browser E2E tests (final local validation).
- [ ] Promote global gap statuses only after end-to-end evidence.
