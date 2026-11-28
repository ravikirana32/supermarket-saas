# GR7-02 implementation checklist

- [x] Immutable held-sale snapshot schema and tenant RLS.
- [x] Held-sale idempotent create/list/resume/void APIs.
- [x] POS customer search API.
- [x] POS bill history API and receipt reprint lookup.
- [x] POS quantity editing with server re-quote.
- [x] Split-cart staging and merge-back UI.
- [x] Update master gap register and remediation history.
- [ ] Atomic exchange replacement sale and exchange receipt.
- [ ] Separate split-cart checkout.
- [ ] Provider-specific refund initiation/retry/reconciliation/disputes.
- [ ] Refund credit-note/accounting journal posting.
- [ ] Pending external tender reservation recovery.
- [ ] Cash denomination/handover/safe custody/bank deposit workflows.
- [ ] PostgreSQL, RLS, concurrency, API, Electron and E2E runtime verification.
