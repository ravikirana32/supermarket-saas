# P223 Implementation Checklist

- [x] Inspect actual API startup, Express server and Sequelize connection.
- [x] Add dependency-injected liveness/readiness routes.
- [x] Preserve liveness independent of PostgreSQL.
- [x] Add database-backed readiness with sanitized 503 failure response.
- [x] Mount endpoints in the real API server.
- [x] Add success/failure HTTP tests.
- [x] Add API router import/mount inventory verifier.
- [x] Add disposable PostgreSQL migration + API HTTP smoke workflow.
- [ ] Execute API TypeScript build and Vitest suite.
- [ ] Execute fresh-database migrations and HTTP liveness/readiness smoke.
- [ ] Reconcile failures and update evidence-backed gap statuses.
