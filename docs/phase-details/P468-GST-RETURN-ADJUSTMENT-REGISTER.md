# P468 — GST return adjustment register

Date: 2026-12-04  
Status: Source delivered; runtime validation pending  
Section: F  
Gap: GAP-203 (remains PARTIAL)

## Delivered
- Added an audited GST return adjustment register for customer/supplier credit notes, debit notes, prior-period corrections, advance adjustments and other tax-advisor-reviewed adjustments.
- Records adjustment direction, reporting period, optional original period, taxable base, CGST/SGST/IGST/cess, optional HSN/SAC, source reference and supporting evidence.
- Amounts are stored in the tenant functional currency. The service derives total tax from the component amounts, validates the adjustment date against the return period, and uses idempotency key plus request fingerprint to protect retries.
- Added independent MFA maker-checker review, tenant RLS, immutable adjustment scope, guarded pending-to-terminal transitions and append-only events.
- Approved/pending/rejected adjustment evidence feeds GST component reconciliation and the GST preparation pack.
- GST summary now explicitly labels output-minus-input as a preliminary difference before statutory ITC set-off and return adjustments; the legacy field remains for compatibility and is not represented as final tax payable.
- Store Admin provides create, refresh, approve and reject controls.

## Validation
- Contract test authored: `backend/api/scripts/p468-gst-return-adjustment-register-contract.test.mjs`.
- Test execution, migration/rollback, PostgreSQL/RLS, idempotency/concurrency, TypeScript/build, API and browser acceptance were not run; owner-deferred.

## Gap/status
GAP-203 remains PARTIAL. This is an internal adjustment register and preparation input, not statutory interpretation, automated tax set-off, GSTN validation or filing. No gap-count/status promotion.
