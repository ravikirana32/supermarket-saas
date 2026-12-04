# P382 — Encrypted supplier PAN and taxpayer classification

## Delivered
- Added a tenant-scoped supplier tax profile for Indian PAN, PAN-holder legal-entity classification and finance review status.
- PAN format is validated and the fourth PAN character must match the declared legal-entity classification.
- PAN is encrypted using AES-256-GCM with a 12-byte random IV and authentication tag. A keyed HMAC supports duplicate detection; only a masked PAN is returned. Plaintext PAN is not stored or exposed.
- Encryption requires \`SUPPLIER_TAX_ID_ENCRYPTION_KEY\` as a base64-encoded 32-byte key. The service fails closed when it is absent or malformed.
- Supplier tax profile submission requires recent MFA. A different user must review and accept/reject with an evidence reference and note; all events are append-only and tenant-isolated.
- Review status is explicitly manual finance review, not government/issuer verification.

## API
- GET /procurement/suppliers/:supplierId/tax-profile
- PUT /procurement/suppliers/:supplierId/tax-profile
- POST /procurement/supplier-tax-profiles/:profileId/review

## Boundaries
- No PAN issuer API verification, document upload/storage or automatic no-PAN TDS rate calculation is claimed. GAP-204 remains PARTIAL.
- Key rotation and migration of any legacy supplier tax_number values are separate security operations; legacy free-text fields are not read by this feature.
- Local key provisioning, migration/RLS, TypeScript/build, API and browser acceptance remain owner-deferred.

## Acceptance
- Added focused P382 source contract tests; authored but not executed here.
