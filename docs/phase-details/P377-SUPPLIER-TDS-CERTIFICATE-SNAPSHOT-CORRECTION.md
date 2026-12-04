# P377 — Supplier TDS certificate payment snapshot correction

## Defect corrected
The payment-approval request applied a verified lower/nil certificate, but subsequently replaced the enriched TDS rule snapshot with a rule-only snapshot. This dropped `certificateId` and certificate cap evidence before the payment was posted. As a result, later payments could fail to count prior taxable base against that certificate's cumulative cap. The final rule liability account was also restored even when a nil-rate certificate had reduced withholding to zero.

## Delivered
- The final immutable payment snapshot now combines the selected effective-dated rule and verified certificate evidence.
- Preserves certificate ID/number, authorized effective rate, prior certificate base consumed and optional cumulative base cap.
- Recomputes the TDS amount using the certificate-authorized effective rate.
- Nil-rate certificates omit the TDS liability account, avoiding an invalid account-without-TDS posting; lower-rate certificates use their authorized rate.
- Retains existing supplier row locking, certificate row locking, date validity and cumulative base cap enforcement.

## Boundaries
- No statutory rates or thresholds are hard-coded or represented as legal advice; tenant finance configuration remains authoritative pending professional review.
- GAP-204 remains PARTIAL for secure document upload/storage, issuer verification, PAN/taxpayer classification, statutory catalogue/reporting and three-way exception resolution.
- Local TypeScript/build, payment/ledger integration, PostgreSQL/RLS/concurrency and browser acceptance remain owner-deferred.

## Acceptance
- Added focused source contract tests for certificate snapshot retention, effective-rate calculation, nil-rate posting and cumulative cap enforcement. Tests are authored but not executed here.
