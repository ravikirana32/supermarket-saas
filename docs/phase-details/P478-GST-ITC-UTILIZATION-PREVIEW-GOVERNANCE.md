# P478 — Governed GST ITC utilization preview records

Date: 2026-12-04  
Status: Source delivered; runtime validation pending  
Section: F  
Gap: GAP-203 remains PARTIAL

## Delivered
- Persisted the server-calculated preliminary GSTR-3B ITC utilization preview as a tenant-scoped immutable JSON snapshot with SHA-256 digest, reporting period, functional currency and opening-credit evidence reference.
- Added idempotent creation and independent recent-MFA maker-checker approval/rejection. The preview snapshot and source evidence are immutable; decision events are append-only.
- Store Admin now creates durable preview requests and displays the pending/reviewed queue.
- Approved previews for the selected period are included in the audited GST preparation pack; the pack warns when no approved preview exists for the exact period.
- Added forced tenant RLS, immutable scope and transition guards.
- Added source contract coverage in `backend/api/scripts/p478-gst-itc-utilization-preview-governance-contract.test.mjs`.

## Scope boundary
- This remains a preliminary internal calculation using user-entered opening electronic credit ledger balances and source data already represented in the application.
- Approval is internal finance review only. It is not GSTN validation, a statutory set-off confirmation, a filed return or a payment.

## Validation
- Contract test authored, not executed.
- Migration/rollback, TypeScript/build, PostgreSQL/RLS/concurrency, API, browser and tax-advisor acceptance were not run; owner-deferred.
- GitHub Actions remain disabled by the repository owner.

## Gap/status
GAP-203 remains PARTIAL. Statutory tax set-off validation, complete opening ledger/payment evidence, GSTN/GSP acceptance and filing remain outstanding. No global gap-count/status promotion.

## Next
P479 — continue GSTR-3B preparation completeness, opening liability/ledger evidence and source-to-return reconciliation.
