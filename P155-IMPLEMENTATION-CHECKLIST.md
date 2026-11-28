# P155 Implementation Checklist — GR-07 Evidence Provider Runtime

- [x] Provider-neutral adapter runtime and explicit registration.
- [x] Secret-manager resolver interface using external secret references.
- [x] Health-check, retrieval and deletion method contracts.
- [x] Bounded timeout and retry controls.
- [x] Failure classification for authorization, not-found, timeout, transient and permanent outcomes.
- [x] P152 retrieval SHA-256 and exact-size verification exercised against fake adapter.
- [x] P152 deletion approval contract exercised against fake adapter.
- [x] Fake adapter idempotent deletion and operation-call tests.
- [x] API/root package scripts and release-preflight gate.
- [x] Phase docs, roadmap, tracker and open-gap register updated.
- [ ] Select and approve a concrete provider/API contract.
- [ ] Implement provider-specific adapter and secret-manager connector.
- [ ] Apply/rollback PostgreSQL migrations (no new migration required in P155).
- [ ] Validate MFA/RBAC, provider sandbox, API runtime and browser E2E.
