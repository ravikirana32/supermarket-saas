# P774 — Delhivery exchange replacement cancellation and NDR lifecycle

## Scope delivered
- Exchange replacement carrier shipments retain their exchange fulfilment identity in cancellation processing.
- Successful cancellation requests append a deduplicated cancellation event to exchange replacement fulfilment history. Repeated or already-pending cancellation requests do not issue another provider mutation.
- Implemented the Delhivery NDR action APIs already mounted by the delivery router: reattempt, edit recipient details and defer delivery, with provider validation, MFA route guard, tenant/store/shipment scoping, action idempotency and audit history.
- Persisted provider action IDs and correlate bulk action outcomes to the exact shipment waybill. Exchange fulfilments receive submitted/result events; unknown transport outcomes require manual review and are not automatically retried.
- Store Admin labels exchange replacement shipments distinctly.

## Validation
- Added P774 source-contract tests and `test:p774-delhivery-exchange-operations` script.
- Tests authored, not executed. Build/typecheck, PostgreSQL/RLS, transaction/concurrency, Delhivery staging, browser and device acceptance are deferred.
- No master gap is marked resolved from source-only evidence.
