# P269 Implementation Checklist

- [x] Add per-store referral active flag and bonus points configuration.
- [x] Add tenant/store/customer-scoped referral code and attribution tables.
- [x] Enforce forced RLS on referral data.
- [x] Generate cryptographically random stable customer/store codes.
- [x] Apply referral code via authenticated or verified guest session.
- [x] Reject self-referral, repeat referral and existing store customers.
- [x] Award both parties only after first referred order is paid and completed.
- [x] Use idempotent immutable ledger entries for both referral rewards.
- [x] Add authenticated/guest APIs and storefront invite/apply panel.
- [x] Add migration/rollback, contract tests, CI wiring and documentation.
- [ ] Points redemption at checkout and refund/return restoration (P270).
- [ ] Points expiry and expiry worker (P270).
- [ ] Referral fraud scoring, campaign analytics and cross-store pooling.
- [ ] PostgreSQL/RLS/TypeScript/browser runtime execution (blocked by disabled Actions).
