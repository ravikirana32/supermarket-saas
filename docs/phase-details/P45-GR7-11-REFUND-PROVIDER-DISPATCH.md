# P45 — GR7-11 refund provider dispatch

P45 closes the source-level gap between scheduled retry jobs and a provider request. A generic HTTPS adapter is configured by provider code using `REFUND_PROVIDER_ADAPTERS_JSON`, for example:

```json
{
  "provider_code": {
    "endpoint": "https://provider.example/refunds",
    "bearerToken": "injected-secret-value",
    "timeoutMs": 15000
  }
}
```

The worker claims due jobs under tenant context with `FOR UPDATE SKIP LOCKED`, leases them, and sends a stable idempotency key. Provider acceptance is recorded as `submitted`; it does not confirm the refund. Existing signed/provider-authenticated callback processing remains authoritative for `confirmed` state and journal posting.

Timeout, HTTP 5xx and expired lease are ambiguous and become `outcome_unknown`; these jobs are intentionally not resent automatically. Definitive HTTP 4xx/configuration failures become `dispatch_failed` and may be requeued by an MFA-protected operator action. Requeue preserves the same provider idempotency key.

Native provider-specific payloads, signature verification, secret-manager integration, chargeback/dispute synchronization and runtime acceptance remain outstanding. See `P45-DELIVERY-REPORT.md`.
