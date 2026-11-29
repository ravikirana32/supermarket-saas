# P254 Implementation Checklist

- [x] Add terminal secret rotation and versioning.
- [x] Add MFA-protected suspend/resume.
- [x] Add lost-device reporting and immediate server-side revoke.
- [x] Record remote-wipe request without claiming physical wipe.
- [x] Add configurable idle timeout and idle lock.
- [x] Add MFA-protected supervisor unlock.
- [x] Add optional open-cash-shift binding.
- [x] Add migration/rollback, API routes, contract tests and CI wiring.
- [ ] Execute PostgreSQL migration/RLS and concurrent terminal acceptance.
- [ ] Verify Electron secure storage, OS device behavior and managed-device wipe integration.
