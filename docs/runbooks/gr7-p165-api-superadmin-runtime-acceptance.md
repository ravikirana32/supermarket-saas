# GR-07 P165 — Authenticated API and Superadmin Runtime Acceptance

## Safety and prerequisites
Use only a dedicated disposable PostgreSQL database, test identities and sandbox-only credentials. Never use production or paste access tokens, MFA secrets, database URLs or secret values into evidence. Keep provider production activation disabled.

## 1. Prepare the environment
- Install dependencies from the committed lockfile using the pinned pnpm version.
- Start the disposable PostgreSQL target and apply migrations using the existing migration runbook.
- Confirm P164 database ledger and governance probes pass.
- Start the API and Superadmin app using their documented development commands.
- Create two separate test users: one mapped to `platform_security`, one to `platform_operations`. Also create a control user with neither role.
- Ensure the test auth environment can issue a valid recent-MFA context and an expired/no-MFA context.

## 2. Run source acceptance checks
```bash
pnpm verify:p165-api-superadmin-acceptance
```
Expected: 21/21 source assertions. This is a source contract, not a live HTTP test.

## 3. Authenticated API acceptance matrix
Use the API base URL and test tokens in a secure local shell. Do not place tokens in shell history or logs. For each operation, retain only sanitized status code, request ID and result summary.

| Scenario | Expected result |
|---|---|
| No bearer token: registry GET | 401 |
| Authenticated user without read permission: registry/audit GET | 403 |
| Authorized platform role: registry/audit GET | 200 |
| Sensitive POST without recent MFA | rejected by MFA middleware |
| Sensitive POST with recent MFA but missing permission | 403 |
| Dossier POST with authorized role and valid recent MFA | 201; state submitted; production disabled |
| Sandbox certification with invalid digest or checks flag | 400 |
| Approval before sandbox certification | 409 |
| First approval by security role | security review; not production enabled |
| Second approval by distinct operations role | production_approved state only; productionEnabled remains false |
| Second approval by same actor or same role | 409 duplicate approver |
| Credential rotation | version increments; previous approvals invalidated; history stores fingerprints |
| Revoke | state revoked; approvals cleared; production remains disabled |
| Audit GET after operations | ordered event/approval/rotation history available |

Do not assert response details not specified by the current API contract. Record exact sanitized response shapes for any discrepancy.

## 4. Superadmin browser acceptance
- Sign in as the security test user and open Provider Governance.
- Verify registry list and audit history load.
- Submit a valid dossier using an opaque `secret://` reference only.
- Record a sandbox certificate digest from a controlled fixture.
- Record security approval, then sign in as the distinct operations user and record the second approval.
- Verify duplicate actor/role attempt is rejected.
- Rotate the opaque secret reference and verify approvals clear and version increments.
- Revoke the provider and verify state/audit history.
- Verify no credential value is visible in the UI, API response, browser console or audit data.

## 5. Evidence and exit criteria
Retain timestamp, build SHA, migration ledger checksum, sanitized request IDs/status codes, screenshot references, test identity role names (not credentials), and test result. No runtime-related gap can be resolved without reproducible database/API/browser evidence. GAP-108 remains PARTIAL until a real provider, official API documentation, external secret-manager integration and sandbox certification are completed.
