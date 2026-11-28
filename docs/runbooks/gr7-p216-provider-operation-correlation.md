# P216 Provider Operation Correlation Runbook

- Every provider request should carry the P212-generated `x-provider-operation-id` header.
- Keep this value distinct from payment/refund idempotency keys. Do not derive business idempotency from the correlation UUID.
- During sandbox acceptance, capture the operation UUID from the P212 operation-history API and verify the same value appears in provider request logs.
- Inject timeout, connection reset and ambiguous HTTP outcomes. Confirm the same operation UUID appears in the durable FAILED operation record and any provider-side request trace.
- If the provider strips or does not retain the header, retain the internal operation history and document that external correlation is unavailable; do not weaken the governance gate.
