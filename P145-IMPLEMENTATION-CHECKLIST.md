# P145 Implementation Checklist — GR-07 Post-Apply Verification

- [x] Durable immutable repair outcome ledger.
- [x] Append-only operator repair review ledger.
- [x] Run separate read-only verification after successful approved apply.
- [x] Persist verification run independently from apply run.
- [x] Compare approved repair count with actual repaired count.
- [x] Capture residual missing, drifted, orphan and identity-collision counts.
- [x] Classify verified, partial and failed outcomes.
- [x] Elevate partial/failed outcomes to critical operational health.
- [x] Consume approval after apply success; never auto-retry apply.
- [x] Add MFA/permission-protected review and follow-up dry-run queue.
- [x] Add Superadmin repair outcome and review history.
- [x] Add contract/source verification and runbook.
- [ ] PostgreSQL migration 116 apply/rollback.
- [ ] Live apply/post-verify integration and concurrency acceptance.
- [ ] Live MFA/API audit, full build and browser E2E.
