# P82 — GR-07 / GAP-102 dispute operator workspace and permission completion

## Objective

Complete the tenant-operator application flow for provider refund disputes and evidence lifecycle management, and repair missing tenant-owner grants for GR-07 permissions introduced after the original RBAC bootstrap.

## Delivered

- Added the Superadmin **refund-disputes** workspace with tenant-scoped dispute listing/filtering and dispute registration.
- Added dispute status transitions and verified provider snapshot synchronization with required operator notes and explicit confirmation.
- Added deadline alert listing/filtering and audited acknowledgement. The UI explains that acknowledgement does not change the provider deadline and that alert generation remains the deadline worker's responsibility.
- Added secure evidence upload for PDF/JPEG/PNG up to 640 KiB, with browser-side validation matching the API contract.
- Added evidence file metadata listing and a tenant/dispute-scoped short-lived download URL endpoint. The API resolves the evidence record under the active tenant/dispute before asking the configured storage gateway for a signed URL; raw object keys are not returned.
- Added provider evidence submission and controlled reconciliation actions for ambiguous/processing submissions. UI eligibility mirrors the backend's allowed states and does not expose blind resend controls.
- Added dispute event history, evidence submission status, provider references and evidence file metadata to the operator detail view.
- Added migration `202611260071-gr07-refund-dispute-operator-permissions.sql` to grant the existing GR-07 retry, dispute, synchronization, evidence and deadline permissions to `tenant-owner`. This corrects permissions that had been registered in later migrations but were not assigned by the earlier one-time tenant-owner bootstrap.
- Changed the binary evidence upload route to require the dedicated `billing.refund.dispute.evidence.upload` permission. The legacy evidence-reference attachment permission remains separate.

## Security and lifecycle boundaries

- All API operations derive tenant identity from authenticated tenant context; the UI never submits a tenant ID.
- Mutations continue to require recent MFA and their dedicated permission.
- Evidence download URLs are short-lived (300 seconds), HTTPS-only, and constrained by the configured storage origin validation already used by the submission client.
- Evidence metadata and download lookups require both tenant ID and dispute ID; the file ID alone is insufficient.
- Provider snapshot synchronization is an operator-submitted verified snapshot, not an automated claim that the provider was contacted.
- Provider evidence acceptance is not a dispute win or a financial refund confirmation.
- No direct refund journal, refund confirmation, or retry dispatch mutation was added.

## Validation performed in the authoring environment

- Node built-in UI contract tests: 3/3 PASS.
- TypeScript syntax/transpilation checks: 6/6 PASS (Superadmin entry, dispute panel, UI contract, billing routes, evidence storage service, evidence submission service).
- Node TypeScript syntax checks for changed backend files: PASS.
- Superadmin package JSON parse: PASS.
- Static checks for permission grants, tenant/dispute-bound evidence metadata/download queries, route permission gates and operator UI API wiring: PASS.
- Cumulative P81 archive SHA-256 and ZIP integrity: PASS before extraction.
- Full dependency-backed Vite build/typecheck, PostgreSQL migration execution, forced-RLS, storage gateway, browser/API integration and provider sandbox tests were not run. Local/deployed acceptance is intentionally deferred to the user's final validation cycle.

## GAP outcome

P82 completes the missing application-side dispute operator workflow and tenant-owner permission wiring that can be implemented without deployed external services. GAP-102 remains PARTIAL only for the deferred local/deployed acceptance gates: PostgreSQL forced-RLS/rollback/concurrency, storage gateway, actual provider sandbox/native SDK, callback delivery, and end-to-end refund/dispute financial acceptance. No status promotion is claimed.
