# P166 Implementation Checklist

- [x] Lock the provider governance row before revocation.
- [x] Return explicit 404 when the provider row does not exist.
- [x] Keep revoked state and production-revoked flag in one transaction.
- [x] Clear prior approvals in the same transaction.
- [x] Append immutable governance audit evidence in the same transaction.
- [x] Add source verifier for revoke authorization, lock, 404, cleanup and audit behavior.
- [x] Add root/API package scripts.
- [x] Preserve production-disabled behavior.
- [ ] Execute disposable PostgreSQL integration suite.
- [ ] Execute authenticated API/MFA/RBAC and browser acceptance in target environment.
