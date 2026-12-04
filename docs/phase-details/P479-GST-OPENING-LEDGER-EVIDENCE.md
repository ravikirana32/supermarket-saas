# P479 — GSTR-3B opening ledger and liability evidence

Date: 2026-12-04  
Status: Source delivered; runtime validation pending  
Section: F  
Gap: GAP-203 remains PARTIAL

## Delivered
- Added tenant-scoped opening balance evidence for electronic cash ledger and opening tax liability by GSTR-3B return period and as-of date.
- Captures IGST, CGST, SGST, cess, interest and late-fee minor-unit balances, functional currency, source reference, evidence reference and operator note. Cash-ledger entries cannot include interest/late-fee components; zero balances are valid evidence.
- Added idempotent creation and independent recent-MFA approval/rejection. Only one approved record per tenant/period/balance type is allowed; source values are immutable and events append-only.
- Store Admin exposes capture/list/review. Approved evidence for the selected return month is included in the audited GST preparation pack; missing cash-ledger or opening-liability evidence is surfaced as a warning.
- Added forced tenant RLS and source contract coverage in `backend/api/scripts/p479-gst-opening-ledger-evidence-contract.test.mjs`.

## Scope boundary
- Values and references are transcribed by finance users from GST Portal statements. The application does not fetch or independently verify GST portal balances.
- Evidence approval is internal review only; it does not establish a portal balance, statutory liability or filed return.

## Validation
- Contract test authored, not executed.
- Migration/rollback, TypeScript/build, PostgreSQL/RLS/concurrency, API, browser and tax-advisor acceptance were not run; owner-deferred.
- GitHub Actions remain disabled by the repository owner.

## Gap/status
GAP-203 remains PARTIAL. Portal balance synchronization/verification, full statutory liability computation, GSTN/GSP validation and filing remain outstanding. No global gap-count/status promotion.

## Next
P480 — continue source-to-return reconciliation and period-level completeness for GSTR-3B.
