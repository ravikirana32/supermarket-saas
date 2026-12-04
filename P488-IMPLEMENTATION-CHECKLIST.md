# P488 Implementation Checklist

- [x] Inspect P487 main baseline and reserve exception schema.
- [x] Add immutable resolution request and reviewer decision records.
- [x] Add forced RLS and platform permission policies.
- [x] Add idempotent MFA-protected proposal API.
- [x] Require exact-release, tenant-matched balanced journal for corrected proposals.
- [x] Prevent self-approval and duplicate decisions.
- [x] Add read queue and Superadmin review controls.
- [x] Repair P486 contract file paths.
- [x] Update roadmap, phase tracker, Section F kickoff, continuation state and master gap register.
- [ ] Execute Node contract tests locally.
- [ ] Apply and rollback migration against PostgreSQL; verify RLS and concurrency.
- [ ] Run API, TypeScript/build and Superadmin browser acceptance.
- [ ] Obtain finance sign-off and provider sandbox evidence.
