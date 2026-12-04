# P595 Implementation Checklist

- [x] Add next-attempt/last-attempt timestamps and retry-policy version.
- [x] Apply capped exponential backoff to exchange refund dispatch.
- [x] Enforce ten-attempt ceiling and manual-review terminal state.
- [x] Make worker honor durable next-attempt schedule.
- [x] Expose next/last attempt timing in Store Admin.
- [x] Add migration/rollback, regression contract and update Section F docs.
- [ ] Execute migration/RLS, worker concurrency, build/browser, finance and Razorpay sandbox acceptance.
