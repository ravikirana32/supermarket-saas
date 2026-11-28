# P79 — GR-07 / GAP-102 provider evidence-submission adapter hardening

## Objective
Harden the provider-native dispute evidence submission boundary so malformed, oversized, ambiguous, or provider-specific responses cannot be mistaken for accepted evidence or trigger an unsafe duplicate submission.

## Changes
- Added a strict provider-specific evidence-submission adapter profile with validated provider codes, HTTPS endpoint rules (development loopback exception only), bounded bearer-token values, rejected unknown fields, reserved-key protection through a null-prototype map, and configurable accepted/rejected/pending/not-found status aliases.
- Added explicit normalized outcomes: `accepted`, `rejected`, `pending`, `not_found`, and `unknown`. Unknown/future status values never imply acceptance or definitive rejection.
- Replaced unbounded provider response `.text()` parsing with the shared streamed JSON-object reader. Submission responses are capped at 16 KiB and reconciliation responses at 8 KiB; JSON media type, UTF-8, and object shape are enforced.
- Provider submission is marked `submitted` only when the HTTP response is successful, the normalized provider status is explicitly accepted, and a valid bounded provider submission ID is present.
- Provider-reported pending submissions become `provider_processing` and retain the provider reference for later reconciliation. Rejected responses become `failed`; unknown/missing/malformed responses become `outcome_unknown` and preserve a usable provider reference when available.
- HTTP 408/409/425/429, 5xx, redirects and unclassified response classes are treated as ambiguous for submission dispatch. Definitive other 4xx responses are rejected. Reconciliation HTTP 404 remains a non-terminal not-found result; it does not mark evidence rejected.
- Reconciliation uses the same provider-specific aliases and verifies any returned submission ID against the stored ID. Provider-supplied reason text is control-character-stripped and bounded before persistence.
- Added a 10-attempt ceiling for definitive failed evidence submissions, and made `provider_processing` require reconciliation rather than re-submission.
- Added a dependency-free contract probe and Vitest contract cases. Command: `cd backend/api && npm run test:refund-dispute-evidence-submission-contract`.

## Validation
- Evidence-submission adapter contract probe: 22/22 assertions PASS.
- Existing evidence-storage contract probe: 15/15 assertions PASS.
- Strict standalone TypeScript compile for pure evidence-submission and storage contracts: PASS.
- TypeScript syntax checks for changed service and contract files: PASS.
- Full dependency-backed Vitest/API build, PostgreSQL forced-RLS/rollback/concurrency, live provider/storage gateway, webhook delivery and end-to-end dispute acceptance were not run because dependencies and deployed services/credentials are unavailable in this workspace.

## Boundaries
- No database migration was added; `provider_processing`, event types and attempt-count limits are already represented by the P69/P70 schema migrations.
- No refund, journal, settlement or dispute financial outcome is inferred from evidence-submission acceptance.
- Provider acceptance only means the evidence submission request was accepted by the provider; it is not a dispute win or financial refund confirmation.
- GAP-102 remains PARTIAL pending named-provider sandbox/native SDK certification and deployed PostgreSQL/RLS/concurrency/API/storage/E2E acceptance.
