# P160 Implementation Checklist

- [x] Add PostgreSQL provider governance schema.
- [x] Add approval persistence with actor/role uniqueness per credential version.
- [x] Add append-only hash-linked audit events and mutation-blocking trigger.
- [x] Add transaction-aware repository with row locks.
- [x] Add persistent revocation and approval invalidation.
- [x] Keep production disabled and credentials external-reference-only.
- [x] Add repository contract probe and source verifier.
- [x] Add rollback SQL and operator runbook.
- [ ] Apply migration against target PostgreSQL and test rollback in a disposable database.
- [ ] Wire authenticated routes and Superadmin operations UI (P161).
- [ ] Validate MFA/RBAC, concurrency and browser E2E in deployment environment.
