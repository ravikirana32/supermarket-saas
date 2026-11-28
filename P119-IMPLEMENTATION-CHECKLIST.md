# P119 Implementation Checklist — GR-07 Concurrent On-call Assignment Protection

- [x] Use a shared transaction-scoped PostgreSQL advisory lock for automatic shift handover capacity decisions.
- [x] Use the identical tenant/team lock key for acknowledgement-timeout re-escalation.
- [x] Acquire the lock before reading aggregate operator workload and selecting a capacity slot.
- [x] Preserve existing workflow, schedule, receipt and operator row-locking behavior.
- [x] Preserve `SKIP LOCKED` worker batching and manual-assignment protection.
- [x] Add source integration checks for lock scope and ordering.
- [x] Add a PostgreSQL probe for same-team exclusion, transaction release and independent team scopes.
- [x] Add root/API package scripts and P119 documentation/history.
- [ ] Execute PostgreSQL probe against the user's local PostgreSQL environment.
- [ ] Run multi-worker stress tests with seeded tenant/team/operator/workflow data.
- [ ] Run forced-RLS/cross-tenant, API/Superadmin build and browser/operator E2E acceptance.
