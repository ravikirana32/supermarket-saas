# GR-01 — Final Implementation Checklist

- [x] Refresh-token history, rotation and replay revocation.
- [x] MFA enrollment, encrypted seed, recovery codes and disable verification.
- [x] MFA login challenge and one-time challenge consumption.
- [x] MFA assurance retained across refresh.
- [x] 10-minute MFA step-up for sensitive RBAC mutations.
- [x] Tenant role create/list and permission catalogue.
- [x] Tenant member role assignment.
- [x] Store member role assignment.
- [x] Platform role create/list and user assignment.
- [x] Secure initial platform administrator bootstrap command.
- [x] Shared atomic distributed request throttling.
- [x] Durable append-only security event logging.
- [x] Tenant-scoped session revocation preserving other tenant sessions.
- [x] Migration and documentation history updated.

## Deferred verification (not implementation gaps)
- [ ] Apply/rollback migrations in PostgreSQL.
- [ ] Semantic TypeScript typecheck and package builds after dependencies are installed.
- [ ] API/Vitest integration tests.
- [ ] Cross-tenant RLS and session-revocation integration tests.
- [ ] Browser, POS and mobile E2E.
- [ ] Local bootstrap command execution against a controlled database.
