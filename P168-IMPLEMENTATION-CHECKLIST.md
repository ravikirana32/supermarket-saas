# P168 Implementation Checklist

- [x] Add explicit opt-in PostgreSQL acceptance suite.
- [x] Require explicit disposable-target acknowledgement.
- [x] Refuse production-like database names.
- [x] Check governance schema prerequisites.
- [x] Test unknown-provider revoke has no database mutations.
- [x] Test duplicate actor and duplicate role rejection.
- [x] Test concurrent distinct-role approval persistence.
- [x] Test revoke approval cleanup and audit-chain continuity.
- [x] Repair P154–P159 verifier path resolution for package-script execution.
- [x] Register API and root package scripts.
- [x] Extend static release preflight to require P160–P168 governance verifiers and runtime artifacts.
- [x] Run P154–P168 source/contract command regressions.
- [x] Add verification and execution runbook.
- [ ] Execute suite against a disposable PostgreSQL instance.
- [ ] Execute authenticated HTTP/MFA/RBAC tests with provisioned identities.
- [ ] Execute Superadmin browser acceptance.
