# GR-07 P169 — Authenticated API, MFA and RBAC Acceptance

## Purpose
P169 adds executable middleware unit coverage and a disposable-target HTTP acceptance harness for the provider governance endpoints. It does not replace P168 PostgreSQL transaction tests or Superadmin browser acceptance.

## Safety requirements
- Use a disposable, isolated test database and a non-production API instance.
- Do not run against production, customer data or a live provider.
- Keep provider production activation disabled.
- Provision test users and sessions through the application's supported authentication and MFA flows.
- Never place bearer tokens, MFA secrets, passwords, database URLs or secret-manager values in command history, logs, screenshots or evidence.
- Supply tokens through a secure environment injection mechanism. The harness does not print tokens, response bodies or credential values.

## Required disposable test identities/tokens
| Environment variable | Test identity/session requirement |
|---|---|
| `P169_TOKEN_NO_PLATFORM_PERMISSION` | Active user with no platform governance read permission |
| `P169_TOKEN_PLATFORM_READ` | Active user with persisted platform governance read permission |
| `P169_TOKEN_NO_MFA` | Active session without a recent MFA verification timestamp |
| `P169_TOKEN_EXPIRED_MFA` | Active session whose MFA verification timestamp is older than ten minutes |
| `P169_TOKEN_RECENT_MFA_NO_PERMISSION` | Recent MFA session but no governance manage permission |

All tokens must be valid access tokens issued by the test API. The test database must contain corresponding unrevoked sessions. The harness expects `P169_TOKEN_EXPIRED_MFA` to carry the MFA-verified claim while its persisted session timestamp is stale, so it exercises the actual step-up age check.

## 1. Source-level middleware tests
From repository root:

```bash
pnpm --dir backend/api test:p169-authz-unit
pnpm --dir backend/api verify:p169-authenticated-api
```

The unit suite covers missing bearer credentials, revoked/expired sessions, inactive users, missing/stale/recent MFA, persisted permission denial and rejection of client-supplied role claims.

## 2. Live HTTP acceptance
Start the API against the disposable migrated database. Inject `P169_API_BASE_URL`, the five test tokens above, and these explicit safety flags:

```bash
P169_API_ACCEPTANCE=1 P169_API_TARGET=disposable P169_API_BASE_URL="$DISPOSABLE_API_BASE_URL" P169_TOKEN_NO_PLATFORM_PERMISSION="$TOKEN_NO_PERMISSION" P169_TOKEN_PLATFORM_READ="$TOKEN_READ" P169_TOKEN_NO_MFA="$TOKEN_NO_MFA" P169_TOKEN_EXPIRED_MFA="$TOKEN_EXPIRED_MFA" P169_TOKEN_RECENT_MFA_NO_PERMISSION="$TOKEN_RECENT_MFA_NO_PERMISSION" pnpm --dir backend/api test:p169-authenticated-http
```

The script exercises:
- No bearer token → HTTP 401.
- Authenticated user without platform permission → HTTP 403.
- Persisted platform read permission → HTTP 200.
- Missing MFA → HTTP 403 `MFA_STEP_UP_REQUIRED`.
- Expired MFA → HTTP 403 `MFA_STEP_UP_REQUIRED`.
- Recent MFA but missing manage permission → HTTP 403 `PLATFORM_PERMISSION_DENIED`.

The script refuses production-like hostnames and does not print bearer tokens or response bodies. The explicit opt-in flags are mandatory; without them the script reports SKIP and performs no HTTP requests.

## 3. Dual-control and UI acceptance still required
P168 covers PostgreSQL dual-approval concurrency, duplicate actors/roles, revocation cleanup and audit immutability. Execute P168's integration suite against the same disposable DB. Then complete P165's Superadmin browser workflow with two distinct test identities (security and operations). Retain sanitized status codes, request IDs, screenshots, migration checksums and test results only.

## Evidence and gap closure
Record test timestamp, source commit/build SHA, disposable database name (not URL), API base hostname, migration ledger verification, test identity role labels (not credentials), HTTP status and request ID. Do not mark a gap resolved from source-only checks. No provider-production activation is permitted by this phase.
