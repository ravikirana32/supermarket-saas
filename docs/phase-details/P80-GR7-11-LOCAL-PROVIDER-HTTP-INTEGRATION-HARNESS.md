# P80 — GR-07 / GAP-102 local provider HTTP integration harness

## Objective
Exercise the real provider HTTP adapter/client code against deterministic local HTTP fixtures, rather than relying only on pure status-mapping tests or static assertions.

## Implementation
- Extracted evidence-submission HTTP transport into `refund-dispute-evidence-provider-client.ts`. The service retains database transactions, tenant scoping, attempt counters, event persistence and state transitions; the extracted client owns only one HTTP submission or read-only provider lookup and bounded response normalization.
- Submission requests retain the stable idempotency header, bearer authentication, bounded JSON response parsing and explicit accepted/rejected/pending/unknown outcomes.
- Ambiguous HTTP responses (including 409/429/5xx), malformed responses, missing submission IDs and unknown statuses remain `unknown`; the client never retries internally.
- Read-only evidence lookup validates the provider submission identity and returns normalized status/reason without mutating local state.
- Added a local Node HTTP fixture server and a dependency-free integration probe. It compiles the real TypeScript provider adapter, capability contract, evidence-storage contract, evidence-submission contract and provider client, then makes real loopback HTTP requests.
- Added a Vitest suite for the extracted evidence provider client and the package command `npm run test:refund-provider-http-integration`.

## Integration scenarios exercised
- Refund dispatch accepted with provider reference and stable idempotency propagation.
- Definitive 422 rejection versus ambiguous 409, 429 and 503 outcomes.
- Malformed, oversized, wrong-content-type and reference-less provider responses.
- Read-only refund reconciliation for accepted, rejected, processing and not-found aliases.
- Unsupported status-lookup capability and missing provider-code rejection.
- Evidence submission accepted, pending, rejected, conflict/unknown, malformed and missing-ID outcomes.
- Evidence reconciliation accepted, pending, rejected, unknown status, provider identity mismatch, 404 and 503.
- Evidence-storage presign JSON response, invalid content type, malformed JSON, oversized response, tenant prefix, traversal and encoded traversal validation.

## Validation
- Local provider HTTP integration probe: 61/61 assertions PASS.
- Existing provider conformance probe: 84 assertions PASS.
- Evidence submission contract probe: 33 assertions PASS.
- Evidence storage contract probe: 15 assertions PASS.
- Strict standalone TypeScript compilation of the actual adapter/client/contracts: PASS (performed by the integration probe).
- Node TypeScript syntax checks for changed service/client/test sources: PASS.
- No database migration added.

## Not run / acceptance boundary
- Vitest and dependency-backed full API build/typecheck (dependencies are absent in the supplied workspace).
- PostgreSQL forced-RLS, transaction rollback, concurrent worker/callback/reconciliation, live worker/API and tenant authorization integration.
- Actual payment-provider or dispute-provider sandbox/native SDK certification, deployed evidence-storage gateway, webhook delivery and end-to-end refund journal/dispute acceptance.
- The local fixture server proves HTTP contract behavior against the actual client code; it is not provider certification and does not execute the database-backed service transaction flow.

## Gap outcome
GAP-102 remains PARTIAL. Register counts remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED. No status/count promotion.
