# P95 — GR-07 Late Capture Refund Liability

## Scope
Record a verified provider capture as an explicit refund liability when the POS bill has already closed or the stock reservation has expired. This closes the gap between receiving an authenticated external capture and safely handling the fact that the original sale can no longer be fulfilled.

## Delivered
- Added a pure late-capture eligibility contract. It requires an authenticated callback, a pending or previously failed tender, exact amount/currency equality, no provider-status conflict and no valid stock reservation.
- The signed payment callback continues to leave the tender and bill unposted when a late capture cannot be fulfilled. For a cancelled/closed bill or expired reservation it now creates an idempotent `billing.payment_capture_recovery_obligations` record linked to the payment reconciliation case.
- Added a forced-tenant-RLS obligation table with exact provider event/reference, amount, currency and payload hash evidence. Duplicate callback retries converge on the same obligation.
- Added a permission-protected read API and a POS desktop queue showing the amount, bill/tender state, provider identity and explicit refund-due warning.
- No stock issue, tender confirmation, bill posting or sales journal is created by this liability path.

## Deliberate boundary
This phase records the liability and exposes it to operators; it does not dispatch a refund or mark a refund as paid. The existing refund-intent schema requires an adjustment/return relationship and is not silently repurposed for an unrelated late payment. A governed external refund-dispatch workflow and signed refund confirmation remain follow-on work.

## Validation
- Late-capture contract probe: 8 assertions.
- Source verification: 8 assertions.
- TypeScript syntax/transpilation and package JSON checks are recorded in the P95 verification report.
- PostgreSQL migration execution, RLS integration, signed-provider sandbox and full financial E2E remain deferred to the final local validation cycle.
