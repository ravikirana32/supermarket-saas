# GR-07 P170 — Superadmin Browser Acceptance

## Safety boundary
Run only against a dedicated disposable PostgreSQL database and non-production API. Keep production provider activation disabled. Use sandbox-only provider fixtures and opaque `secret://` references. Never enter actual secret values or capture credentials, MFA seeds, bearer tokens, database URLs or raw response bodies in screenshots/logs.

## Preconditions
1. Follow P165 to provision two distinct test identities: one `platform_security`, one `platform_operations`, plus a user without platform permissions.
2. Ensure recent-MFA and stale/no-MFA sessions can be created through the application's normal authentication/MFA flow.
3. Apply migrations to the disposable DB and execute the P168 PostgreSQL suite.
4. Start API and Superadmin from the same build. Configure `VITE_API_URL` to the disposable API base ending in `/api`.
5. Sign in through the Superadmin app; do not inject role claims or bypass the application's session flow.

## Source-level acceptance
```bash
pnpm --dir apps/superadmin verify:p170-evidence-provider-ui
pnpm --dir apps/superadmin test:evidence-provider-governance-ui
pnpm --dir apps/superadmin build
```
The first two commands verify the UI integration contract. They are not browser automation. Build requires installed dependencies.

## Browser workflow
1. Sign in as the `platform_security` test identity with recent MFA.
2. Open the Provider Governance tab. Confirm registry loads and refresh works.
3. Select a provider row and open Audit. Confirm approvals, rotations and append-only events are rendered.
4. Submit a complete provider dossier using only an opaque `secret://` reference and sandbox URLs. Confirm submitted state and production disabled.
5. Record a sandbox certificate digest from a controlled fixture. Confirm invalid digest is blocked by the UI and API.
6. Record the first approval as the security identity. Confirm this is not production activation.
7. Sign out, sign in as the distinct `platform_operations` identity with recent MFA, and record the second approval. Confirm the API state is approved but `productionEnabled` remains false.
8. Attempt a second approval with the same actor/role; confirm it is rejected.
9. Rotate to a different opaque secret reference. Confirm explicit browser confirmation, credential version increment and approval invalidation.
10. Revoke the provider with an explanatory reason. Confirm explicit browser confirmation, revoked state, cleared approvals and audit event.
11. Inspect browser UI, console and sanitized API summaries. Verify no raw credential values, tokens or MFA secrets are present.
12. Repeat key sensitive actions with missing/stale MFA and a user without permission. Confirm the server denies them; hiding a button is not authorization.

## Evidence
Retain timestamp, build SHA, migration ledger checksum, sanitized request IDs/status codes, screenshots with no secrets, role labels (not usernames or credentials), and results. Do not record raw provider data or access tokens.

## Exit criteria and gap handling
- P170 source verifier and UI contract tests pass.
- Superadmin build and browser workflow pass against disposable services.
- P168 PostgreSQL integration and P169 authenticated HTTP matrix pass.
- Evidence is reproducible and sanitized.
- Only then may corresponding runtime gaps be promoted. No gap status changes are made by source checks alone.
