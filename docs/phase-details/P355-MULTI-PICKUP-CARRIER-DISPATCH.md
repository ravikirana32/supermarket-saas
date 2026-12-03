# P355 — Multi-pickup carrier dispatch adapter

## Delivered
- Added a configurable platform-level multi-pickup carrier adapter for a consolidated parent-order delivery run.
- Dispatch payload contains all child-store pickup addresses, delivery IDs, slot windows, the customer drop-off address and the P354 route preview.
- Requires an HTTPS carrier endpoint, explicit multi-pickup capability and provider idempotency-key support; uses the consolidated run UUID as the stable idempotency key.
- Persists provider run ID, shared tracking code and provider ETA on success.
- Network errors, ambiguous HTTP outcomes and malformed/identity-incomplete success responses move the run to outcome_unknown; deterministic provider rejection moves it to attention_required. No new shipment is sent on blind retry.
- Append-only run event evidence records request, outcome-unknown, rejection and successful dispatch.

## Configuration contract
Set MARKETPLACE_MULTI_PICKUP_CARRIERS_JSON to a JSON object keyed by carrier code. Each value requires:
- baseUrl: HTTPS provider origin
- apiKey: provider credential (secret; never commit it)
- createPath: relative path on the same origin
- supportsMultiPickup: true
- supportsIdempotencyKey: true
- responseFields: optional dotted paths for providerRunId, trackingCode and estimatedDeliveryAt

## Boundaries
- Carrier-specific credentials/onboarding and provider sandbox acceptance are external deployment tasks. This generic adapter does not claim any named carrier is enabled.
- Provider lookup/reconciliation for outcome_unknown, signed carrier webhooks and per-child delivery-state convergence remain P356+.
- Local provider/network, migration, RLS, build/typecheck/tests and browser acceptance remain owner-deferred.
