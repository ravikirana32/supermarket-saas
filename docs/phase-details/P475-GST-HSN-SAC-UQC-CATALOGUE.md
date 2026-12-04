# P475 — Governed HSN/SAC and UQC reference catalogue

Date: 2026-12-04  
Status: Source delivered; runtime validation pending  
Section: F  
Gap: GAP-203 remains PARTIAL

## Delivered
- Added tenant-scoped, effective-dated HSN/SAC catalogue entries with code type, description, optional GST UQC mapping, source authority/reference and pending/approved/rejected lifecycle.
- Catalogue entry creation requires recent MFA; a different finance user must approve/reject with a note.
- Approval serializes by tenant/code/type and rejects overlapping approved effective periods.
- Added a date-bounded POS/ecommerce sales snapshot validation report. It counts missing HSN/SAC, codes without an approved tenant catalogue match, approved entries without UQC mappings, UQC mismatches and configured matches.
- Added Store Admin create/review/list and sales validation controls.
- Added forced tenant RLS, immutable catalogue scope, transition guards and append-only events.
- Added source contract coverage in `backend/api/scripts/p475-gst-hsn-sac-catalogue-contract.test.mjs`.

## Scope boundary
- The catalogue is tenant-maintained and requires source provenance; it is not a bundled official CBIC/GSTN master and does not automatically prove code validity.
- HSN/SAC and UQC correctness still requires a tax professional to curate the authoritative source data and confirm the applicable effective period.
- The report is a configured-reference match, not statutory return validation. It currently validates outward POS/ecommerce snapshots; supplier purchase classification is not certified by this report.

## Validation
- Contract test authored, not executed.
- Migration/rollback, TypeScript/build, PostgreSQL/RLS/concurrency, API, browser and tax-master data acceptance were not run; owner-deferred.
- GitHub Actions remain disabled by the repository owner.

## Gap/status
GAP-203 remains PARTIAL. Official catalogue verification, complete statutory return validation, provider/GSTN acceptance and filing remain outstanding. No global gap-count/status promotion.

## Next
P476 — integrate the governed HSN/SAC/UQC reference match into GSTR-1 readiness and the audited GST preparation pack, without representing tenant-curated entries as official certification.
