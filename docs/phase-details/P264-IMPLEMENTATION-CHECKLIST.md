# P264 Implementation Checklist

- [x] Extend verified guest checkout to accept COD and online payment.
- [x] Preserve the validated guest delivery address and selected delivery slot.
- [x] Fail closed when hosted payment adapter configuration is missing or provider code differs.
- [x] Expose a public, rate-limited adapter capability endpoint without secrets.
- [x] Add guest-scoped hosted payment session creation.
- [x] Verify payment ownership against guest tenant, store and customer before creating session.
- [x] Add guest-scoped read-only payment status lookup.
- [x] Add web storefront guest online payment and payment-return status verification.
- [x] Add Expo guest online payment and payment-return status verification.
- [x] Retain guest cart on pending/failed online attempt and support fresh idempotency key for a new order.
- [x] Add contract tests, CI wiring and phase/gap/roadmap docs.
- [ ] Execute PostgreSQL/RLS migration and integration tests.
- [ ] Execute provider sandbox success/failure/duplicate/late-callback and expiry recovery.
- [ ] Execute browser, iOS and Android device E2E.
- [ ] Add automatic same-order expired-session renewal, refunds and chargebacks.
