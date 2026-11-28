# P90 — GR-07 Payment Status Convergence

## Objective
Converge P89's read-only payment-provider status snapshots with the existing authenticated payment callback and settlement transaction without treating a status poll as a payment instruction.

## Delivered
- Added `payment-status-convergence-contract.ts` to compare the latest provider status snapshot with the incoming signed callback's provider reference and provider event ID.
- `confirmPaymentFromAdapter` now locks and reads the tenant/tender-scoped status snapshot before payment event processing.
- A prior `failed` snapshot, provider-reference mismatch, or provider-event-ID mismatch creates an idempotent `billing.payment_reconciliation_cases` row with reason `PROVIDER_STATUS_CALLBACK_CONFLICT` and returns `reconciliationRequired` without confirming the tender, posting the bill, issuing stock, or updating paid/balance totals.
- Compatible evidence proceeds through the existing signed callback validation, payment event idempotency, partial-tender aggregation, stock issue, and bill-posting transaction. The callback remains authoritative; no worker or status-poll result posts financial state.
- Added contract and source verification probes and root/API package scripts.

## Safety boundaries
- P89 provider status polling remains read-only.
- P90 does not synthesize provider event IDs, callback payload hashes, signatures, or provider references.
- A mismatch is routed to reconciliation rather than silently selecting one provider result.
- Partial settlement is still driven by the existing callback transaction: confirmed tenders and exchange credits are aggregated; the bill posts and stock is issued only when no pending tender remains and paid amount equals bill total.
- Late capture after bill closure or reservation expiry continues to be routed to reconciliation by the existing callback service.

## Validation
- Payment status convergence contract probe: 10/10 PASS.
- P90 source contract probe: 7/7 PASS.
- P89 provider status adapter/worker probes and P88 expiry-alert/P87 refund-reconciliation regression probes are retained in the cumulative archive; rerun separately during final acceptance.
- PostgreSQL transaction/RLS/concurrency, provider sandbox, signed callback, stock and finance ledger E2E acceptance remain deferred to final local/deployed validation.

## Gap status
GAP-095 and GAP-108 remain PARTIAL. No status promotion is claimed because provider-specific certification and database/deployed E2E acceptance remain outstanding. Register counts remain 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED, 2 DEFERRED.
