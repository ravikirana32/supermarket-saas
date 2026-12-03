# P353 — Dedicated supplier portal application

## Delivered
- Added a separate React/Vite supplier portal workspace under apps/supplier-portal, with tenant-scoped sign-in and MFA verification.
- Supplier users can view their purchase orders, accept/reject orders with idempotent responses, and view their own TDS certificate submissions.
- Added supplier certificate submission UI for section, certificate number, authorized rate, optional base cap, validity and secure evidence reference.
- Certificate submissions remain pending until finance independently verifies them; supplier ownership is enforced by the API.
- Added root workspace scripts for supplier portal development/build.

## Boundaries
- This UI accepts an evidence reference; it does not upload binary documents or verify issuer signatures. Secure object storage and issuer-side validation remain outstanding.
- App dependency install, typecheck/build, browser/mobile, auth/MFA and end-to-end acceptance remain owner-deferred.
