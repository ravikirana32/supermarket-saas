# P39 — GR7-10 Provider Callback Replay Integrity

## Callback acceptance rules

A provider callback is an exact replay only when the stored event matches all of:
- tenant-scoped provider event identity (provider code + provider event ID)
- tender ID for a payment, or refund intent ID for a refund
- provider reference
- payload SHA-256 hash
- event type

Any mismatch under an existing provider event ID fails closed. An already-confirmed tender/refund receiving a different event ID is not treated as a replay; it returns a reconciliation-required result so an operator can inspect provider-side duplicate/late events.

## Boundaries

This phase does not contact a payment/refund provider, execute a second capture/refund, or automatically resolve reconciliation cases. It relies on the existing unique provider-event constraints and tenant-scoped transaction boundaries. GAP-101 remains PARTIAL pending database and provider runtime acceptance.
