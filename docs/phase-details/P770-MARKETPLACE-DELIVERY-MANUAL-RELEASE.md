# P770 — Exceptional multi-store carrier manual release

## Scope
Provide an audited escape hatch for a consolidated marketplace delivery run that has never been handed to a carrier, but cannot be safely progressed through normal dispatch.

## End-to-end implementation
- Platform Operations and Platform Security can request an exceptional release only for a run in `ready_for_dispatch` with no provider run ID or tracking code.
- The API proves every child delivery is still queued, unassigned and has no external carrier claim/status or active carrier shipment.
- The proof is normalized, hashed and stored with the request. The second operator must be a different user and must complete recent MFA.
- Approval recomputes the full cross-tenant proof under tenant/user RLS context and rejects if any delivery, carrier shipment or run identity changed.
- Successful approval atomically marks the parent run cancelled (released back to store-level fulfilment) and appends immutable run and platform audit events.
- Superadmin UI provides request, pending queue, proof summary and independent approval. No customer contact/address data is displayed.

## Safety boundaries
- Unknown, dispatched, in-transit, delivered, tracking-identified or provider-referenced runs cannot be manually released.
- Any child driver assignment, external carrier claim/status or non-terminal carrier shipment blocks release.
- No automatic carrier cancellation or duplicate booking is attempted.
- The requester cannot approve their own request.

## Validation
- Source-contract tests registered; not executed in this environment.
- PostgreSQL migration/RLS, transaction/concurrency, API build, Superadmin browser, and multi-tenant integration acceptance remain owner-deferred.
