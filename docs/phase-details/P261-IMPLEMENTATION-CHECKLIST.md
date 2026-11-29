# P261 Implementation Checklist

- [x] Add fail-closed provider adapter environment settings.
- [x] Require HMAC secret, provider code, fixed return/callback URLs and exact HTTPS checkout origins when adapter is enabled.
- [x] Enforce HTTPS for production adapter, return and callback URLs.
- [x] Add tenant/customer-owned payment session creation API.
- [x] Sign exact outbound adapter payload with HMAC-SHA256.
- [x] Use stable adapter idempotency key and bounded timeout.
- [x] Validate session ID, HTTPS checkout URL, allowlisted origin and bounded expiry.
- [x] Persist provider session metadata and reuse unexpired sessions.
- [x] Expose online payment only when configured in storefront.
- [x] Redirect to hosted checkout without trusting arbitrary provider URLs.
- [x] Preserve signed provider callback as sole payment confirmation authority.
- [x] Add migration 143/rollback, env example, contract tests, CI and docs.
- [ ] Configure named PSP credentials and callback reachability.
- [ ] Execute named PSP sandbox, API/PostgreSQL/RLS, duplicate-session concurrency and browser return E2E.
- [ ] Add mobile deep-link return, status polling, refunds and chargebacks (later phases).
