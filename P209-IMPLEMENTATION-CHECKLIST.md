# P209 Implementation Checklist — Provider Governance and Operational Incidents

- [x] Tenant-scoped provider registration lifecycle backed by a recent sandbox certification.
- [x] HTTPS origin validation and strict secret-manager URI validation; no raw secret input.
- [x] Independent MFA-authenticated provider approval with requester/approver separation.
- [x] Staged credential-reference rotation with revision checks and independent activation.
- [x] Immediate provider revocation that clears active credential association and records immutable history.
- [x] Immutable credential reference identity; state changes are retained and audited.
- [x] Append-only provider lifecycle command history and idempotent command IDs.
- [x] Stale/degraded worker, dead-letter threshold and failed audit integrity incident detection.
- [x] Tenant-scoped incident creation, acknowledgement, mitigation, resolution and closure workflow.
- [x] Optimistic revision control for incident state transitions.
- [x] Database migration with tenant forced RLS, immutable event records and persisted permissions.
- [x] Authenticated API routes with recent MFA and persisted platform permissions for commands.
- [x] Contract tests, static verifier, operational readiness artifacts and runbook.
- [ ] Apply migration in PostgreSQL and validate constraints, forced RLS and DB-role grants.
- [ ] Integrate provider secret references with a live secret manager and validate credential rotation against a real provider sandbox.
- [ ] Validate multi-operator approval/revocation and concurrent revision conflicts through live API integration tests.
- [ ] Run incident detection against live worker/outbox telemetry and validate on-call escalation delivery.
- [ ] Obtain independent security approval before any production provider activation.
