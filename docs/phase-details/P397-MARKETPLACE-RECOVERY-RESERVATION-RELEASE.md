# P397 — Marketplace recovery reservation expiry and safe release

## Delivered
- Extended the existing marketplace Razorpay reconciliation worker to track provider-order lookup misses for checkout attempts whose order-create outcome was ambiguous and whose provider order ID was never persisted.
- A release requires two exact-note provider order searches that return no matching order, with the attempt at least 24 hours old and the checks at least 24 hours apart. Malformed provider list responses are not treated as absence.
- Only attempts still in `creating` or `outcome_unknown`, with no provider order ID and no provider payment ID, are eligible. Captured, identified, pending or otherwise ambiguous provider orders retain their reservations.
- On the second confirmed absence, one transaction marks the attempt failed, releases only its still-reserved recovery allocations, decrements each seller receivable's reserved amount, and writes append-only recovery and parent-order events.
- The existing provider reconciliation worker performs this lifecycle automatically; no separate worker process is required.
- The Superadmin queue exposes released reservation status and immutable release event metadata through the existing recovery event history.

## Safety boundaries
- A failed payment is not sufficient to release a reservation: a known Razorpay Order can remain payable. The release gate only applies when no matching provider order can be found in two separated lookups.
- Provider sandbox behaviour, eventual-consistency assumptions, local migration/RLS, worker concurrency, build and UI acceptance remain owner-deferred.
- Platform-wide percentage/rolling reserve policy remains separate follow-up work under GAP-182.

## Acceptance
- Added `scripts/p397-marketplace-recovery-reservation-release-contract.test.mjs` and a root test command. The contract is authored but not executed in this environment.
