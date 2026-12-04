# P436 — Foreign supplier tax identity and review lifecycle

## Delivered
- Added a dedicated foreign supplier tax identity record for non-India tax residency, separate from the Indian PAN profile.
- Foreign TINs are normalized, encrypted with AES-256-GCM using country-bound associated data and keyed HMAC; APIs return only a masked identifier.
- Captures ISO alpha-2 country code, legal entity type, tax form type, validity dates, evidence reference and optional treaty article/relief claim.
- Added supplier-portal submit/list workflows and tenant procurement read/manage APIs.
- Finance review is MFA-protected and maker-checker enforced; resubmission resets the profile to pending review and appends an immutable event.
- Treaty relief claims are recorded but do not alter withholding automatically. Domestic withholding remains the default until separately approved treaty-specific tax rules exist.
- Added tenant RLS, append-only event evidence, unique supplier/country identity constraints and rollback migration.

## Boundaries
- This phase does not verify foreign tax identifiers with government issuers, store uploaded documents, submit official eTDS/FVU returns or apply treaty rates.
- Secure document upload/storage, government verification, official filing and three-way exception resolution remain GAP-204 work.
- Local PostgreSQL/RLS, encryption-key, TypeScript/build, API and supplier-portal browser acceptance remain owner-deferred.

## Acceptance
- Added P436 source contract tests; authored but not executed in this environment.
