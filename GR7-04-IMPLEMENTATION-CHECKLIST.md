# GR7-04 Implementation Checklist

- [x] Post balanced refund journal when cash refund is confirmed.
- [x] Post balanced refund journal when trusted provider refund callback confirms.
- [x] Use stable `pos_refund` source identity to prevent duplicate journals.
- [x] Allocate partial refund between net sales and output tax in integer minor units.
- [x] Record late provider payment capture after cancellation/closure.
- [x] Enforce tenant RLS and provider-event uniqueness on reconciliation cases.
- [x] Add reconciliation list/filter endpoint.
- [x] Add MFA-protected resolve/reject endpoint.
- [x] Advance GAP-107 and GAP-108 only to PARTIAL.
- [ ] Execute migration against PostgreSQL and verify forced RLS.
- [ ] Run semantic TypeScript typecheck and Vitest.
- [ ] Run provider callback/API integration and finance journal reconciliation tests.
- [ ] Complete remaining GR-07 exchange, provider, cash-custody and runtime requirements.
