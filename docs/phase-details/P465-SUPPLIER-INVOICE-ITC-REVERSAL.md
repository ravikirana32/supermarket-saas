# P465 — Supplier invoice ITC reversal workflow

Date: 2026-12-04  
Status: Source delivered; migration/runtime validation pending  
Section: F  
Gap: GAP-203 (remains PARTIAL)

## Delivered
- Added component-level ITC reversal requests against previously eligible supplier invoice ITC, with reason code, evidence reference and note.
- Reversal amounts are recorded separately for CGST/SGST/IGST/cess and must sum to the request total.
- Pending and approved reversal requests reserve component balances; cumulative reversal cannot exceed the original eligible amount for any component.
- Requester cannot be the invoice creator or original ITC reviewer; approver must differ from requester, invoice creator and ITC reviewer.
- Added independent approval/rejection, immutable request scope, forced tenant RLS and append-only events.
- GST purchase HSN summary now reports approved/pending reversal amounts and net eligible ITC; GST component reconciliation and preparation pack include reversal evidence.
- Store Admin exposes reversal request and approval workflow.

## Important limitation
Approval records the reversal decision only. It does not yet post the accounting journal, create GST return amendment/reversal rows or certify statutory eligibility. P466 continues the journal/accounting workflow.

## Validation
- Focused source contract authored: `backend/api/scripts/p465-supplier-invoice-itc-reversal-contract.test.mjs`.
- Contract execution, migration/rollback, PostgreSQL/RLS/concurrency, TypeScript/build, API and browser acceptance were not run; owner-deferred.

## Gap/status
GAP-203 remains PARTIAL. Accounting journal posting, statutory return adjustment disclosures, GSTN validation/submission and tax-owner acceptance remain outstanding. No count/status promotion.

## Next
P466 — post approved ITC reversal accounting journals with configured accounts and idempotency.
