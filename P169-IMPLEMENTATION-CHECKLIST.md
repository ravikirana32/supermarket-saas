# P169 Implementation Checklist

- [x] Add middleware unit tests for bearer authentication and session validity.
- [x] Cover active/inactive user and revoked/expired session rejection.
- [x] Cover missing, stale and recent session-backed MFA.
- [x] Cover persisted permission allow/deny and reject client-supplied role claims.
- [x] Add opt-in disposable-target HTTP acceptance harness.
- [x] Cover 401 unauthenticated, 403 permission/MFA denial and 200 authorized read.
- [x] Prevent token, response body and credential logging.
- [x] Add production-host guard and explicit HTTP opt-in flags.
- [x] Add P169 source verifier, runbook, phase detail and package scripts.
- [x] Extend static release preflight for P169 artifacts.
- [x] Run P169 source verifier (22/22).
- [x] Run P168–P167 and P160–P165 source regression checks.
- [x] Run documentation and static release preflight checks.
- [ ] Execute Vitest middleware suite after installing locked dependencies.
- [ ] Execute live HTTP acceptance against disposable API with secure test-token injection.
- [ ] Execute P168 disposable PostgreSQL integration suite.
- [ ] Execute P165 Superadmin browser acceptance.
