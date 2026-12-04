# P378 — Supplier TDS threshold and nil-certificate preview consistency

## Delivered
- TDS preview now aggregates `tds_base_minor` for the same supplier, section and India financial year, matching payment approval rather than summing gross supplier payments across unrelated sections.
- Preview applies the verified effective-dated lower/nil certificate, reports effective rate and certificate evidence, and enforces the cumulative taxable-base cap.
- Nil-rate certificate payments retain taxable base, TDS section, zero rate, rule ID and certificate snapshot. Future section thresholds and certificate caps can therefore include those payments even though no TDS liability is posted.
- Updated the supplier-payment consistency constraint and lookup index, with rollback migration.

## Boundaries
- Preview remains advisory; locked payment approval is authoritative under concurrent requests.
- No statutory rates/thresholds are hard-coded. Tenant-configured rule values require finance/legal review.
- GAP-204 remains PARTIAL for secure document upload/storage, issuer verification, PAN/taxpayer classification, statutory catalogue/reporting and three-way exception resolution.
- Local migrations, PostgreSQL/RLS/concurrency, TypeScript/build and contract execution remain owner-deferred.

## Acceptance
- Added source contract tests for section-specific accumulation, certificate rate/cap preview and nil-rate taxable-base persistence. Tests are authored but not executed here.
