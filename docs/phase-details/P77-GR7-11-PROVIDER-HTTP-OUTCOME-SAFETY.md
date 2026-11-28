# P77 — GR-07 / GAP-102 Provider HTTP outcome safety

## Scope
Correct generic refund-provider HTTP classification and provide a reproducible conformance suite for the adapter and retry lifecycle.

## Implementation
- Added `RefundDispatchOutcome = accepted | rejected | unknown` to the provider adapter result.
- 2xx responses remain accepted only after a valid provider reference is received.
- HTTP 408, 409, 425 and 429 are ambiguous. All 5xx and otherwise unclassified statuses are also ambiguous.
- Only non-ambiguous 4xx statuses are treated as definitive rejection.
- The dispatch worker maps `unknown` to `outcome_unknown`; it does not allow the operator to requeue until the existing read-only reconciliation workflow provides authoritative evidence.
- Added provider-code format validation and control-character-safe original provider-reference validation before network access.
- Added 84-assertion dependency-free Node probe, plus Vitest cases for HTTP outcome classification and request validation.

## Safety invariant
A provider HTTP response that may correspond to an already-processed idempotent refund must not be converted to `dispatch_failed`, because that state can enable requeue. Ambiguous responses must be reconciled by the original refund-intent ID and idempotency key. Provider acceptance still means `submitted`, not financially confirmed; authenticated confirmation remains responsible for financial posting.

## Verification
Run:

```bash
cd backend/api
npm run test:refund-provider-contract
```

The probe compiles the actual adapter and lifecycle TypeScript modules with the installed TypeScript compiler and runs 84 assertions without requiring Vitest, database services or provider credentials.

## Remaining acceptance
Provider-native contract/sandbox certification, live callback delivery, PostgreSQL forced-RLS/rollback/concurrency and full deployed API/worker/E2E financial acceptance remain outstanding. GAP-102 remains PARTIAL until these are evidenced.
