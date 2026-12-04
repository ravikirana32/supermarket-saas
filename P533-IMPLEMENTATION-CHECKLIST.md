# P533 Implementation Checklist

- [x] Create payment links for authenticated customer-due exchange settlements.
- [x] Validate exact order, quote and customer ownership.
- [x] Persist durable attempt identity and checkout URL.
- [x] Reuse signed Razorpay payment-link return and webhook verification.
- [x] Confirm exact amount, currency, settlement and provider-link identity.
- [x] Add append-only event replay/collision protection.
- [x] Block blind retries after unknown/requesting outcomes.
- [x] Add tenant-RLS migration and source contract.
- [x] Update roadmap and gap register.
- [ ] Execute Razorpay sandbox, webhook replay, database/RLS, build and browser acceptance.
- [ ] Implement customer refund execution and guest payment path.
