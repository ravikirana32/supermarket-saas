# P263 Implementation Checklist

- [x] Add Expo guest mode and public store discovery before sign-in.
- [x] Add local guest cart persisted in SecureStore.
- [x] Add email/SMS OTP challenge and verification.
- [x] Add optional alternate-channel transactional fallback consent.
- [x] Store guest capability in SecureStore and call only scoped guest endpoints.
- [x] Add guest COD checkout using server-side pricing/tax/stock/delivery.
- [x] Add guest delivery-slot lookup and GPS coordinate support.
- [x] Add guest order list/detail/cancellation, password claim and logout.
- [x] Revoke/clear guest session and cart when changing stores.
- [x] Add authenticated mobile hosted payment session launch.
- [x] Append payment_id/order_id to provider return URL.
- [x] Parse universal/custom payment return links and persist pending return.
- [x] Add authenticated tenant/customer-owned payment status endpoint and manual status refresh.
- [x] Add contract tests and CI wiring.
- [ ] Configure app-link association files and matching production return host.
- [ ] Execute Expo builds, iOS/Android device tests, OTP delivery, provider sandbox, PostgreSQL/RLS and callback E2E.
- [ ] Add guest online payment, automatic payment polling and refund/chargeback recovery.
