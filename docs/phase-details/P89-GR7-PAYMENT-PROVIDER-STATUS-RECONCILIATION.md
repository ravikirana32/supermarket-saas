# P89 — GR-07 Payment Provider Status Reconciliation

## Scope delivered
- Adds a strict, provider-code-bound payment status adapter configured through `PAYMENT_PROVIDER_STATUS_ADAPTERS_JSON`.
- Performs bounded read-only GET lookups for aged pending POS tenders, keyed by tender ID and original idempotency key.
- Normalizes provider outcomes to `confirmed`, `failed`, `processing`, `not_found` or `unknown`; unrecognized statuses remain `unknown`.
- Persists the latest normalized provider snapshot, provider reference/event ID, check time, attempt count and sanitized error code in a forced-tenant-RLS table.
- Worker limits polling, batch size, minimum age and retry interval; provider credentials are never logged.

## Safety boundary
P89 does not update `billing.tenders`, `billing.bills`, stock, customer balances or finance journals. A provider snapshot is evidence for the next guarded convergence phase, not a financial posting. Even a `confirmed` snapshot must be validated against the authenticated callback/event contract and existing payment amount/currency, provider identity, reservation and ledger rules before settlement. `unknown`, `processing`, `not_found`, malformed responses and lookup failures never imply success or failure.

## Configuration
Set `PAYMENT_PROVIDER_STATUS_ADAPTERS_JSON` to a JSON object keyed by exact `provider_code`. Each entry supports `statusEndpoint`, `bearerToken`, optional `timeoutMs` (1000–60000) and optional `aliases`. Remote endpoints must use HTTPS; HTTP is permitted only for loopback development. Start `pnpm billing:payment-provider-status-reconciliation-worker` from the repository root after migration 076 and provider credentials are configured.

## Validation
- Adapter probe: 8 assertions covering config validation, HTTPS, exact provider identity inputs, read-only GET, normalized/unknown statuses and content-type rejection.
- Source-contract probe: 10 assertions covering bounded worker selection, snapshot persistence, no financial mutation and forced tenant RLS.
- Full PostgreSQL, provider sandbox, concurrent worker, signed callback convergence, E2E and dependency-backed builds remain deferred to final local/deployed validation.

## Gap status
GAP-095 and GAP-108 remain PARTIAL. P89 adds provider status snapshots but does not auto-settle payment tenders. No gap status promotion.
