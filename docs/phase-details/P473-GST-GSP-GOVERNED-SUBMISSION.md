# P473 — Governed GST GSP connector and return submission lifecycle

Date: 2026-12-04  
Status: Source delivered; runtime validation pending  
Section: F  
Gap: GAP-203 remains PARTIAL

## Delivered
- Added tenant-scoped GST GSP connector configuration with HTTPS URL validation, encrypted client ID/secret storage using AES-256-GCM, tenant/config-bound AAD, and masked client identifier display.
- Connector creation requires recent MFA and enters pending review. A different finance user must approve or reject it with recent MFA. Only one approved connector may exist per tenant; an approved connector can be disabled by an independent reviewer.
- Added GSTR-1/GSTR-3B submission preparation from the existing date-bounded GST preparation pack. Preparation is blocked when the selected return type has source-readiness blockers.
- Each submission stores an immutable JSON snapshot and SHA-256 digest, requires an idempotency key, and enters independent maker-checker review. Volatile generation timestamps are excluded from the canonical snapshot digest so exact retries remain stable; conflicting replay is rejected. Connector status is revalidated under lock both when preparing and approving a submission.
- Submission approval moves the record to `approved_waiting_transport`; it does not contact GSTN/GSP. The database constrains transport status to `disabled`, and no outbound HTTP client/worker was added.
- Added tenant RLS, forced RLS, immutable source-snapshot transition guards, append-only connector/submission events and Store Admin connector/submission workbench.
- Added focused source contract coverage in `backend/api/scripts/p473-gst-gsp-governed-submission-contract.test.mjs`.

## Security and operational boundaries
- Configure `GST_GSP_CREDENTIAL_ENCRYPTION_KEY` as canonical base64 encoding of exactly 32 random bytes before creating connector records.
- Provider credentials are never returned by listing APIs and are not written to audit metadata.
- Only HTTPS connector URLs are accepted. No endpoint is called by this phase.
- No provider is assumed to be authorized, no GSTN/GSP acknowledgement is fabricated, and no return is labelled filed/submitted.
- Real GSP protocol mapping, outbound transport, request signing/token lifecycle, callback verification, GSTN acknowledgement/CIN capture and sandbox/production acceptance remain future work after the tenant supplies an authorized provider specification and credentials.

## Validation
- Contract test authored, not executed.
- TypeScript/build, migration/rollback, PostgreSQL/RLS/concurrency, credential key provisioning, API, browser and GSP sandbox acceptance were not run; owner-deferred.
- GitHub Actions remain disabled by the repository owner.

## Gap/status
GAP-203 remains PARTIAL. This phase provides governed connector configuration and an auditable submission approval queue only. It does not implement actual GSP/GSTN transport or filing. No global gap-count/status promotion.

## Next
P474 — continue statutory return data validation, provider-specific protocol and acknowledgement lifecycle readiness. Do not enable external transport until the authorized GSP contract and sandbox acceptance are available.
