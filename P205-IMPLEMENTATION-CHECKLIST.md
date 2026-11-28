# P205 Implementation Checklist

- [x] Per-tenant serialized audit head schema.
- [x] Append-only audit event schema with sequence, previous hash and event hash.
- [x] Tenant-scoped event/request idempotency.
- [x] Transactional audit delivery outbox schema with lease/retry/dead-letter state.
- [x] Durable upload intent schema and idempotency.
- [x] Append-only upload reconciliation history.
- [x] Forced RLS policies for all five tenant tables.
- [x] Durable transaction adapter contract and canonical chain verifier.
- [x] Outbox claim/lease/owner/retry state transitions.
- [x] Upload recovery classification and legal-hold/retention protections.
- [x] Contract tests, SQL static checks, verifier, schemas and runbooks.
- [ ] Apply migration and validate PostgreSQL constraints/RLS.
- [ ] Run concurrent audit append and transaction crash-injection tests.
- [ ] Connect durable audit store and external delivery target.
- [ ] Run multi-worker outbox lease/retry/dead-letter acceptance.
- [ ] Connect provider and execute upload failure/recovery/legal-hold tests.
- [ ] Complete owner/security approval.
