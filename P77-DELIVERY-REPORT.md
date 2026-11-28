# P77 Delivery Report — GR-07 / GAP-102

## Objective
Complete all remaining source-level GR-07 / GAP-102 work that can be evidenced in this workspace, with special attention to provider dispatch, retry safety, reconciliation and conformance. Do not promote the gap based on source assertions where provider/deployed runtime acceptance is unavailable.

## P77 changes

### 1. Corrected ambiguous HTTP outcome classification
The prior worker split was unsafe: it treated every non-2xx response below HTTP 500 as a definitive rejection. HTTP 408, 409, 425 and 429 are not portable proof that a refund was not processed. In particular, HTTP 409 can indicate that the provider has already seen the idempotency key.

The adapter now returns a three-way outcome:
- `accepted`: 2xx response with a valid provider reference;
- `rejected`: deterministic non-ambiguous 4xx response;
- `unknown`: HTTP 408, 409, 425, 429, all 5xx and all other unclassified statuses.

The worker uses the explicit outcome and maps `unknown` to `outcome_unknown`. That state is reconciled through the read-only status endpoint before any operator requeue. It never triggers a blind resend.

### 2. Stronger dispatch request validation
- Provider code must match the bounded provider-code format.
- Original provider references are checked for empty/oversized/control-character values before network access.
- Existing positive minor-unit amount, uppercase currency, stable idempotency key and provider-code binding checks remain.

### 3. Dependency-free conformance harness
Added `backend/api/scripts/refund-provider-contract-probe.mjs` and package scripts:
- `cd backend/api && npm run test:refund-provider-contract`
- From repository root: `pnpm refund:provider:contract`

The probe compiles and imports the real TypeScript adapter and pure lifecycle contracts, then runs 84 assertions across:
- dispatch + lookup, dispatch-only and lookup-only provider profiles;
- endpoint/capability requirements and safe diagnostics;
- idempotency key and refund-intent propagation;
- accepted, definitive-rejected and ambiguous HTTP outcomes;
- malformed, oversized and wrong-content-type provider responses;
- provider-reference and request validation;
- provider-specific status aliases and read-only GET reconciliation;
- callback replay and retry lifecycle transitions;
- dispatch authorization, attempt ceiling and operator recovery projection.

Vitest tests were also expanded for ambiguous HTTP statuses and control-character validation.

## Validation performed
- P76 checksum verification: PASS.
- P76 ZIP integrity: PASS.
- Node v22.16.0 syntax checks: PASS for adapter, conformance module, adapter Vitest suite, worker and new probe.
- Strict standalone TypeScript compile: PASS for provider adapter, provider conformance, refund recovery and provider-event pure contracts.
- Dependency-free provider/lifecycle conformance probe: **84/84 assertions PASS**.
- Repository documentation check: PASS (109 non-empty Markdown files).
- Master gap register recount: 194 unique IDs — 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.

## Not run / external acceptance gates
- Vitest and full dependency-backed API build/typecheck: dependencies are absent.
- PostgreSQL forced-RLS, migrations, transaction rollback and concurrent worker/callback/reconciliation integration.
- Live API and worker integration against a deployed database.
- Native provider SDK/API certification and provider sandbox callbacks.
- Provider credentials, real dispatch/status lookup, deployed webhook delivery and end-to-end refund journal/settlement verification.

No provider credentials or named provider were supplied. A generic HTTP adapter and mock conformance suite cannot truthfully certify a specific provider.

## Gap outcome
**GAP-102 remains PARTIAL.** Source-level dispatch/retry/reconciliation safety was advanced, but provider-native and deployed runtime acceptance remain mandatory. No gap count/status promotion.
