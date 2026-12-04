# P537 — Exchange replacement carrier tracking

## Delivered
- Added carrier-code and tracking-code assignment to inventory-issued exchange replacement fulfilments.
- Tracking identity is tenant-unique and assignment is restricted to the fulfilment's store with recent MFA.
- Existing carrier webhook processing now resolves exchange fulfilments when no ordinary delivery record matches.
- Carrier events are payload-hash idempotent and append-only; status transitions are constrained.
- A carrier-delivered event moves the fulfilment to `awaiting_recipient_proof`, not delivered. Recipient proof remains a required separate gate.

## Validation
- Focused source contract authored, not executed.
- PostgreSQL/RLS, carrier webhook integration, build and browser/store acceptance remain owner-deferred.
- Carrier booking is manual tracking assignment; no carrier API booking or proof-of-delivery completion is claimed. GAP-211 remains PARTIAL.
