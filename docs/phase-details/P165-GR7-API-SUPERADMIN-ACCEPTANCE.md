# P165 — GR-07 Authenticated API and Superadmin Acceptance

P165 adds repeatable source-level acceptance checks for the existing governance API and Superadmin panel. It verifies authentication and persisted permissions, recent-MFA gates, two-role approval constraints, sandbox prerequisite, serialized provider-row updates, approval invalidation on credential rotation, fingerprint-only credential history, revocation and production-disabled response invariants. It also checks that the Superadmin panel exposes each governance workflow and avoids raw credential entry.

The live acceptance matrix and evidence requirements are in `docs/runbooks/gr7-p165-api-superadmin-runtime-acceptance.md`. Because this execution environment has no disposable PostgreSQL/API/browser target or test identities, live tests remain pending. No gap status is changed and no provider is activated.
