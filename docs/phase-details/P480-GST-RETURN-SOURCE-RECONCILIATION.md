# P480 — GSTR-3B source-to-return evidence reconciliation

Date: 2026-12-04  
Status: Source delivered; runtime validation pending  
Section: F  
Gap: GAP-203 remains PARTIAL

## Delivered
- Extended the audited GST preparation pack with a selected-period source-to-return reconciliation using the latest approved ITC utilization preview and approved opening electronic cash ledger/tax-liability evidence.
- Calculates component-level preliminary cash requirement from remaining normal liability plus cash-only RCM liability, compares it with the manually captured opening cash ledger, and reports available balance, excess and shortfall.
- Includes opening tax-liability evidence references and components separately; it does not silently add prior-period balances into the current-period tax calculation.
- Adds a warning when preliminary cash requirement exceeds the captured opening cash ledger and retains missing-preview/missing-opening-evidence warnings.
- Includes the reconciliation in the pack's SHA-256 digest and row metrics.
- Added source contract coverage in `backend/api/scripts/p480-gst-return-source-reconciliation-contract.test.mjs`.

## Scope boundary
- Reconciliation is preliminary internal evidence only. Opening balances are manually transcribed and not fetched or verified from GST Portal.
- It does not calculate statutory interest/late fee, determine final cash payable, initiate payment, perform GSTN set-off or file GSTR-3B.

## Validation
- Contract test authored, not executed.
- TypeScript/build, API/browser, PostgreSQL/RLS/query plan and finance/tax-advisor acceptance were not run; owner-deferred.
- GitHub Actions remain disabled by the repository owner.

## Gap/status
GAP-203 remains PARTIAL. Statutory liability calculations, portal balance verification, GSP/GSTN validation and filing remain outstanding. No global gap-count/status promotion.

## Next
P481 — continue period-level GSTR-1/GSTR-3B completeness, adjustment reconciliation and statutory validation readiness.
