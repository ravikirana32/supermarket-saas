# P74 — GR-07 / GAP-102 refund provider adapter conformance

## Objective
Strengthen the normalized refund provider adapter boundary so dispatch and reconciliation responses are bounded, typed and safe to consume before retry workflow state is changed.

## Implemented
- Added an 8 KiB byte-bounded JSON reader shared by dispatch and status reconciliation. It requires `application/json` or a `+json` media type, strict UTF-8, and a plain JSON object; arrays, primitives, malformed JSON and oversized responses fail closed.
- Dispatch 2xx responses require a non-empty provider reference no longer than 180 characters. Invalid types, control characters and oversized values are rejected; references are not silently truncated.
- Reconciliation uses the same provider-reference normalization. `accepted` requires a reference; `rejected`, `processing` and `not_found` remain normalized status values and do not confirm the financial refund.
- Dispatch requests are validated before network access: refund and idempotency identifiers are non-empty and bounded, minor-unit amount is a positive integer string, and currency is uppercase ISO-style three-letter text.
- Non-2xx dispatch responses are classified from HTTP status without parsing or retaining provider error payloads. Non-2xx status lookups remain errors.
- Redirects remain rejected and configured timeout/abort behavior remains in force.

## Tests and validation
- Added Vitest cases for successful dispatch normalization, idempotency header preservation, missing/invalid references, invalid requests, content-type enforcement, non-object JSON, response byte ceiling, HTTP rejection and reconciliation response conformance.
- Node TypeScript syntax checks: PASS for adapter, test and dispatch worker.
- Direct runtime probes: 8/8 PASS.
- Vitest and dependency-backed typecheck/build were not run because API dependencies are absent.
- PostgreSQL/RLS, rollback, concurrency, live worker/API, provider sandbox and E2E acceptance were not run.

## Outcome
GAP-102 remains PARTIAL. The generic normalized contract is safer, but provider-specific payload compatibility, SDK/API certification and deployed runtime acceptance remain outstanding. No gap status/count promotion.
