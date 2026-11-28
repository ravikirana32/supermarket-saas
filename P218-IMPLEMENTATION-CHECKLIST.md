# P218 Checklist

- [x] Add disposable PostgreSQL integration harness around actual P212 repository.
- [x] Refuse non-test DB, superuser/BYPASSRLS role and existing identity/tenant schemas.
- [x] Test tenant RLS isolation.
- [x] Test emergency-disable request serialization against provider operation.
- [x] Test re-enable/release serialization and next-operation recovery.
- [x] Test break-glass revocation serialization and subsequent denial.
- [x] Add verifier, runbook and phase evidence.
- [ ] Execute against disposable PostgreSQL.
- [ ] Execute actual P210 route approval and production-schema migration tests.
