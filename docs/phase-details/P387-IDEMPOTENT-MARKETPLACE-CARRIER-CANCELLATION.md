# P387 — Idempotent consolidated carrier cancellation and recovery

## Delivered
- Added an authenticated parent delivery-run cancellation endpoint.
- Cancellation is only available when the carrier configuration explicitly declares multi-pickup cancellation and idempotency support, and provides a same-origin HTTPS cancel path.
- Uses the parent run UUID as the stable idempotency key and validates provider cancellation status/identity before finalizing.
- Ambiguous network/HTTP outcomes remain outcome_unknown and can be resolved through the existing provider lookup reconciliation path.
- Confirmed cancellation resets parent legs to queued, releases child carrier claims/mappings, and permits store-level fulfilment to resume. A deterministic rejection does not release the carrier claim.
- Cancellation is blocked once any child pickup, in-transit state or recipient-proof stage has begun.
- Provider lookup states cancelled/canceled/voided now converge to the same cancellation finalizer.

## Configuration
Each carrier entry must explicitly set \`supportsCancellation: true\`, \`supportsIdempotencyKey: true\`, and a relative \`cancelPath\` containing \`{reference}\`. Cancellation remains disabled otherwise.

## Boundaries
- Provider-specific cancel API contracts and sandbox acceptance must be configured per carrier. No carrier is claimed as enabled by default.
- Local provider, TypeScript/build and browser acceptance remain owner-deferred.

## Acceptance
- Added focused P387 source contract tests; authored but not executed here.
