# P41 — Provider settlement statement reconciliation

P41 adds a tenant-scoped ingestion and matching path for provider settlement statement lines.

## API
- `POST /billing/provider-settlement-statements` — imports a bounded batch of statement lines; requires recent MFA and `billing.provider.settlement.import`.
- `GET /billing/provider-settlement-statements/:batchId` — returns batch summary and per-line reconciliation evidence.

Each line carries provider reference, credit/debit direction, amount in minor units, ISO currency, optional occurrence time and description. Credit lines are matched to confirmed provider tenders; debit lines are matched to confirmed provider refund intents. Matching requires a unique candidate and exact amount/currency.

## Outcomes
- `matched`: unique owner and exact amount/currency.
- `amount_mismatch`: unique owner but amount differs.
- `currency_mismatch`: unique owner but currency differs.
- `unmatched`: no provider reference candidate.
- `ambiguous`: candidate exists but owner direction is inconsistent or more than one eligible owner exists.

Imports are idempotent by tenant/idempotency key and request fingerprint. Provider statement reference is unique per tenant/provider. Evidence is retained in tenant-RLS tables. No financial state is changed by import or matching; mismatches require separate controlled review/correction work.

GAP-101 remains PARTIAL pending database/runtime/provider and E2E acceptance.
