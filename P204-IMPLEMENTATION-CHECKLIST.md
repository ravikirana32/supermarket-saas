# P204 Implementation Checklist

- [x] Provider adapter method boundary and strict contract.
- [x] Upload key, byte size, digest, media type and metadata validation.
- [x] Immutable create semantics and provider receipt parity.
- [x] Metadata normalization and legal-hold-aware tombstone boundary.
- [x] Append-only audit reference ledger, canonical SHA-256 chain and verifier.
- [x] Sensitive-field redaction and required audit event fields.
- [x] Deny-by-default verified-claims identity boundary, permission and tenant checks.
- [x] Evidence upload orchestration, idempotency and optimistic version concurrency.
- [x] Lifecycle transition delegation and reconciliation findings.
- [x] Contract tests, readiness artifacts, verifier, runbook and roadmap updates.
- [ ] Real provider adapter and security evidence.
- [ ] Upstream identity signature validation and production permission middleware.
- [ ] Durable transactional audit persistence and WORM/retention evidence.
- [ ] Real database transaction, concurrent worker and recovery acceptance.
- [ ] Real evidence lifecycle and owner/production approval.
