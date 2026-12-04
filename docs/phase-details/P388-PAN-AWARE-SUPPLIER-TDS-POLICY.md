# P388 — PAN-aware supplier TDS rule selection

## Delivered
- Supplier TDS rules now support three explicit PAN policies: optional (backward-compatible default), require a finance-accepted PAN profile, or apply a separately configured no-PAN rate.
- No-PAN rates are validated in the 1–10,000 basis-point range; the apply-no-PAN policy cannot be saved without a rate.
- TDS preview and payment approval both inspect the tenant-scoped supplier tax profile. A profile is treated as PAN-accepted only after independent finance review; pending/rejected/missing profiles use the configured no-PAN rate or fail when PAN is required.
- Verified lower/nil-rate certificate application is gated on a finance-accepted PAN profile. Effective rate, policy, masked PAN, profile status and legal-entity classification are snapshotted in the payment approval request.
- Existing TDS rules default to optional policy, preserving existing supplier payment behavior until a finance user explicitly configures a PAN policy.

## Boundaries
- This uses finance-accepted PAN profile status, not government PAN issuer verification. Official no-PAN statutory interpretation and rate configuration remain the tenant finance owner's responsibility.
- Foreign supplier tax identity, secure document upload/storage and official eTDS/FVU filing remain outstanding. GAP-204 stays PARTIAL.
- Local migration/RLS, API, TypeScript/build and finance browser acceptance remain owner-deferred.

## Acceptance
- Added focused P388 source contract tests; authored but not executed here.
