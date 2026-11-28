# GR7-01 Implementation Checklist

- [x] Checkout request fingerprint persisted and checked on replay.
- [x] Return/void/exchange adjustment request fingerprint persisted and checked on replay.
- [x] Refund request fingerprint persisted and checked on replay.
- [x] Refund requires a confirmed tender from the original bill.
- [x] Refund method and currency must match original tender.
- [x] Cumulative refunds capped against original tender amount.
- [x] Cumulative refunds capped against adjustment total.
- [x] Cash movement request fingerprint persisted and checked on replay.
- [x] Migration 049 added in ordered transactional sequence.
- [x] Contract regression cases added.
- [ ] PostgreSQL migration execution and catalog/RLS verification.
- [ ] Vitest execution and full semantic TypeScript build.
- [ ] POS API/provider and Electron E2E validation.
- [ ] Complete remaining GR-07 scope: editable/held carts, full exchanges, provider refunds/reconciliation, cash settlement/journals and reports.

No master gap is promoted in GR7-01.
