# P352 — Supplier portal TDS certificate submission

- Added supplier-portal certificate listing and submission endpoints.
- Submission is bound to the authenticated user's supplier-contact relationship; supplier IDs outside that relationship are rejected.
- Supplier submissions require recent MFA, idempotency key/fingerprint, an active TDS rule covering the certificate period and evidence reference; they enter pending status for finance verification.
- Finance verification remains the only path to activating lower/nil deduction treatment. Supplier portal file upload/storage and issuer-side validation remain outstanding.
- Migration/rollback add tenant-scoped idempotency for portal certificate submissions. Local database/RLS/build/test/browser acceptance remains owner-deferred.
