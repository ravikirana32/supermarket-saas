# P52 Delivery Report — GR7-11 refund dispute recovery

## Delivered
1. Added provider polling worker `backend/api/scripts/refund-dispute-provider-poll-worker.ts` and package command `billing:refund-dispute-provider-poll-worker`. It polls configured providers for active disputes, validates snapshots and applies events through the existing tenant-scoped dispute state machine and event idempotency checks.
2. Added configurable provider adapter map `REFUND_DISPUTE_POLLING_ADAPTERS_JSON`, bounded polling interval and batch size. Unconfigured providers are skipped; failed provider requests are logged without exposing API tokens.
3. Added HTTPS evidence storage gateway adapter `refund-dispute-evidence-storage.ts` and authenticated upload endpoint `POST /billing/refund-disputes/:disputeId/evidence/upload`.
4. Evidence upload accepts PDF/JPEG/PNG only, enforces a 640 KiB binary limit, validates file signatures, calculates SHA-256 and uses a stable storage idempotency key. PostgreSQL stores append-only metadata and the object key, not file bytes.
5. Added migration `202611250067-gr07-dispute-evidence-files.sql` with tenant-forced RLS, append-only trigger, metadata constraints and upload permission. Added migration `202611250068-gr07-dispute-poll-cursor.sql` to rotate polling fairly across active disputes.
6. Updated environment examples and operational documentation.

## Security boundaries
- Evidence bytes are sent to a separately configured HTTPS storage gateway. This repository does not provide the gateway itself. The gateway must enforce private access, encryption at rest, tenant isolation, retention and legal hold. It should also garbage-collect idempotently uploaded objects that never receive a committed metadata record (for example, if the dispute closes between upload and metadata commit).
- The upload route is protected by authentication, tenant context, recent MFA and a dedicated permission.
- Provider polling uses configured bearer tokens and HTTPS endpoints. The worker is an adapter contract; provider-specific API compatibility must be verified per provider.
- A provider snapshot cannot bypass dispute state transitions. Events are recorded through the existing idempotent service.

## Validation
- TypeScript syntax/transpile diagnostics are checked for changed TypeScript files.
- ZIP integrity and SHA-256 are recorded in the P52 verification report.
- Full semantic typecheck, Vitest, PostgreSQL migration/RLS, storage gateway, live provider polling, concurrency and end-to-end acceptance are not run in this environment.

## Gap status
- GAP-102 remains PARTIAL. Source now includes a provider polling adapter contract and evidence storage gateway integration, but no native provider SDK is configured, no actual object-storage gateway is deployed/verified, no provider evidence submission API is implemented, and runtime acceptance remains outstanding.
- No GAP is promoted to RESOLVED in P52.
