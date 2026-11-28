# P56 — GR7-11: Ambiguous refund dispatch reconciliation

## Objective
Complete the existing GAP-102 refund recovery requirement for ambiguous provider dispatch outcomes. The goal is to determine whether the provider accepted an earlier refund request without blindly sending it again.

## Delivered
- Extended the generic refund provider adapter configuration with optional `statusEndpoint`.
- Added a read-only provider status query using the original provider idempotency key and refund intent ID.
- Added MFA-protected API:
  `POST /api/billing/refund-retries/:jobId/reconcile`
- The route uses existing permission `billing.refund.retry`.
- Reconciliation is allowed only when the retry job is `outcome_unknown` and the linked refund intent is still `pending`.
- Provider statuses map as follows:
  - `accepted` → retry job `submitted`; provider reference is stored.
  - `rejected` → retry job `dispatch_failed`; governed operator requeue remains possible.
  - `processing` → remains `outcome_unknown`.
  - `not_found` → remains `outcome_unknown`; a missing record is not treated as proof that a refund request was never accepted.
- Lookup failures append a `reconciliation_unavailable` event and preserve the ambiguous state.
- Provider acceptance does not confirm a refund or post a financial journal. The authenticated provider refund confirmation remains the financial posting authority.
- The reconciliation flow performs GET only and never repeats the refund POST.

## Provider configuration contract
Example:
```json
{
  "provider_code": {
    "endpoint": "https://provider.example.com/refunds",
    "statusEndpoint": "https://provider.example.com/refunds/status",
    "bearerToken": "replace_with_secret",
    "timeoutMs": 15000
  }
}
```
Set as `REFUND_PROVIDER_ADAPTERS_JSON` for the refund retry worker and API runtime.

The status endpoint receives:
- `idempotencyKey`: original dispatch key, including the `:provider-dispatch` suffix
- `refundIntentId`: persisted refund intent UUID

Expected JSON:
```json
{
  "status": "accepted",
  "providerReference": "provider-ref-123"
}
```
Supported statuses: `accepted`, `rejected`, `processing`, `not_found`. `accepted` must include a provider reference. The provider must guarantee that the lookup refers to the same idempotency key; each real provider still needs its own certified adapter contract.

## Validation
- Node TypeScript syntax checks: passed for changed TypeScript files.
- Runtime adapter probe: passed for GET-only behavior, idempotency-key binding, accepted status parsing and missing-reference rejection.
- Vitest suite not run because dependencies are not installed in the extracted cumulative archive.
- PostgreSQL, provider sandbox, migration/RLS and full API E2E not run.

## Gap status
GAP-102 remains PARTIAL. This phase closes the application-side generic reconciliation workflow only. Provider-native contract certification and full runtime acceptance remain outstanding.
