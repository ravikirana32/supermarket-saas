# P466 — Supplier invoice ITC reversal journal posting

Date: 2026-12-04  
Status: Source delivered; runtime validation pending  
Section: F  
Gap: GAP-203 (remains PARTIAL)

## Delivered
- Added a recent-MFA finance endpoint and Store Admin action to post approved ITC reversal requests as balanced journals.
- Posting requires the supplier invoice and reversal request to be approved, and the posting actor must differ from the requester, reversal reviewer, invoice creator and original ITC/RCM reviewers.
- Converts requested CGST/SGST/IGST/cess amounts using the supplier invoice's stored exchange-rate snapshot and functional currency.
- For standard supplier invoices, credits the original input GST component accounts, or the generic input GST account when that is how the original invoice was posted. For reverse-charge lines, reuses the component offset-account mapping recorded in the original RCM journal event.
- Finance selects an active asset/liability/expense offset account. Journal, unique per-request posting record and append-only event are written in one tenant transaction. Exact retries return the existing posted journal; a different offset account is rejected.
- Reversal request listing and Store Admin show journal number, posting date, functional currency, amount and offset account.
- Corrected P465's double-escaped numeric component validation in the service and API schema; numeric strings now use a digit-class regex.

## Validation
- Contract test authored: `backend/api/scripts/p466-supplier-invoice-itc-reversal-journal-contract.test.mjs`.
- Test execution, migration/rollback, PostgreSQL/RLS, concurrent retries, FX/journal balance, TypeScript/build, API and browser acceptance were not run; owner-deferred.

## Gap/status
GAP-203 remains PARTIAL. P466 posts internal reversal accounting only; statutory blocked-credit/reversal rules, GSTN return adjustment/filing and external validation remain. No gap-count/status promotion.
