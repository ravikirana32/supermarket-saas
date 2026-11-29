# P257 Implementation Checklist

- [x] Add strict offline cash sale event schema validation.
- [x] Validate terminal/store/snapshot time and cash shift ownership.
- [x] Verify line quantity × snapshot unit amount and cash tender total.
- [x] Re-quote current server price/tax/currency before posting.
- [x] Add expected total/currency guards to authoritative checkout.
- [x] Post accepted offline cash sales through standard billing, cash and inventory services.
- [x] Use deterministic bill/tender idempotency keys.
- [x] Persist result bill reference and processing attempts.
- [x] Persist conflicts and expose operator conflict list.
- [x] Add MFA-protected audited conflict dismissal.
- [x] Update POS sync loop to reconcile pending offline sales automatically.
- [x] Add migration/rollback, contract tests, CI and docs.
- [ ] Execute PostgreSQL migration/RLS, billing/stock/cash/finance integration and concurrency tests.
- [ ] Execute full Electron offline/online reconnect and cashier supervisor E2E.
- [ ] Complete provider-specific refunds, advanced exchange allocation and cash deposit reconciliation.
