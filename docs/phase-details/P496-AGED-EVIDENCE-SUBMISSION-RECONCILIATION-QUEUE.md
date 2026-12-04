# P496 — Aged provider evidence submission reconciliation queue

## Delivered
- Added a tenant/dispute-scoped query for provider evidence submissions aged at least five minutes in submitting, outcome_unknown or provider_processing states, requiring a provider submission reference.
- Added an MFA-protected batch reconciliation endpoint using the existing evidence-submission reconciliation permission.
- Batches are bounded to 25 records (UI defaults to 10); each provider lookup runs through the existing provider-operation governance gate and validates provider submission identity.
- Per-item failures are returned independently; reconciliation appends lifecycle events and does not blindly resend evidence or mutate financial records.
- Added a RefundDisputes UI action and a focused source contract.

## Validation
- Regression contract authored, not executed.
- PostgreSQL/RLS, provider sandbox, API, TypeScript/build and browser acceptance remain owner-deferred.
- GAP-102 remains PARTIAL; no provider certification is claimed.
