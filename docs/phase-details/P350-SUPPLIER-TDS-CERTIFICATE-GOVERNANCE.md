# P350 — Supplier TDS lower/nil certificate governance

## Delivered
- Added tenant-scoped supplier TDS certificate records with section, certificate number, authorized lower/nil rate, optional cumulative taxable-base cap, validity dates and evidence reference.
- Certificates enter pending status. A different finance user must verify with recent MFA and a required review note; overlapping verified certificates for the same supplier/section are rejected.
- Revocation requires recent MFA and a reason. Append-only certificate events and tenant RLS are included.
- Rule-backed payment approval now selects a verified, effective certificate, applies its authorized rate, enforces its cumulative base cap and retains certificate identity/evidence in the payment calculation snapshot.
- Corrected TDS annual threshold accumulation to use previously recorded taxable bases for the same section, rather than all supplier payments.
- Corrected approval idempotency to retain the original maker-request fingerprint while storing the server-enriched payload.

## Boundaries
- Evidence reference is an operator-supplied reference; supplier portal upload, issuer-side digital verification, PAN/taxpayer classification and statutory filing/export remain outstanding.
- Existing manual TDS remains supported for compatibility.
- Local migration/RLS/concurrency/build/typecheck/tests/browser and legal/statutory acceptance remain owner-deferred.
