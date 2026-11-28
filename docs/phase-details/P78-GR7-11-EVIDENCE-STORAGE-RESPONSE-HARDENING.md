# P78 — GR-07 / GAP-102 dispute evidence storage response hardening

## Objective
Harden the external evidence-storage gateway boundary so a malformed, oversized, or cross-tenant storage response cannot be persisted as evidence metadata or used to create an unsafe download link.

## Changes
- Added `readBoundedStorageJsonObject`, which requires JSON media types, enforces a streamed byte ceiling even when `Content-Length` is absent or inaccurate, rejects invalid UTF-8/JSON and non-object JSON, and cancels oversized response streams.
- Evidence upload now validates the storage gateway response through the shared reader before persisting metadata.
- Added strict object-key validation: the key must be beneath the exact tenant/dispute prefix, remain within a bounded length, contain no empty/dot/traversal segments, backslashes or control characters, and reject encoded path separators/traversal.
- Requires exact SHA-256 and safe-integer byte-size equality with the uploaded evidence before accepting the storage response.
- Presigned download URL creation now uses the same bounded JSON reader. Returned URLs must be HTTPS, match the exact configured storage origin (including port), and contain no embedded credentials or fragment; expiry remains bounded to the existing short-lived window.
- Added Vitest contract cases and a dependency-free Node probe. Added `npm run test:refund-dispute-evidence-contract`.

## Validation
- Dependency-free runtime probe: 15/15 assertions PASS.
- Strict standalone TypeScript compile of the pure storage contract: PASS.
- TypeScript transpilation syntax checks for changed integration and contract files: PASS.
- Vitest/full API build, PostgreSQL forced-RLS/rollback/concurrency, live storage gateway, provider evidence submission, and end-to-end dispute acceptance were not run because dependencies and deployed services/credentials are unavailable in this workspace.

## Boundaries
- This phase does not claim that an actual storage provider has been certified or deployed.
- It does not change dispute status, provider submission state, refund state, or financial journals.
- No database migration is required.
- GAP-102 remains PARTIAL pending live storage/provider acceptance and the existing database/API/E2E release gates.
