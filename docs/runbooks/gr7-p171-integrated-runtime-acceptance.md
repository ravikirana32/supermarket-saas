# GR-07 P171 — Integrated Disposable Runtime Acceptance

## Safety
Run only against a disposable, isolated PostgreSQL database and non-production API. Never use customer data or live provider credentials. P171 does not apply migrations. Provider production activation remains disabled.

The runner rejects database names without a delimited `test`, `tests`, `integration`, `sandbox` or `ci` token; rejects production-like database names; restricts DB/API hosts to local or test service names; and requires explicit opt-in flags.

## Prerequisites
- Node.js version compatible with the repository.
- pnpm installed and lockfile dependencies installed.
- PostgreSQL migrated with the current repository migrations.
- API running on a local/test host; liveness route `/health/live` returns HTTP 200.
- Five test access tokens issued by the supported login/MFA flow and backed by active test sessions:
  - `P169_TOKEN_NO_PLATFORM_PERMISSION`
  - `P169_TOKEN_PLATFORM_READ`
  - `P169_TOKEN_NO_MFA`
  - `P169_TOKEN_EXPIRED_MFA`
  - `P169_TOKEN_RECENT_MFA_NO_PERMISSION`
- `DATABASE_URL` points to the disposable database.
- `P171_API_ORIGIN` contains only the API origin, e.g. `http://localhost:8080` (not `/api`).

## Run
From repository root, inject secrets using a secure environment mechanism rather than shell history:

```bash
P171_RUNTIME_ACCEPTANCE=1 P171_RUNTIME_TARGET=disposable DATABASE_URL="$DISPOSABLE_DATABASE_URL" P171_API_ORIGIN="$DISPOSABLE_API_ORIGIN" P169_TOKEN_NO_PLATFORM_PERMISSION="$TOKEN_NO_PERMISSION" P169_TOKEN_PLATFORM_READ="$TOKEN_PLATFORM_READ" P169_TOKEN_NO_MFA="$TOKEN_NO_MFA" P169_TOKEN_EXPIRED_MFA="$TOKEN_EXPIRED_MFA" P169_TOKEN_RECENT_MFA_NO_PERMISSION="$TOKEN_RECENT_MFA_NO_PERMISSION" pnpm test:p171-integrated-runtime
```

The runner checks API liveness, then executes:
1. P168 PostgreSQL governance integration (unknown-provider no-mutation, duplicate actor/role, concurrent distinct-role approval, revocation and append-only audit).
2. P169 authentication/MFA middleware unit tests.
3. P169 authenticated HTTP acceptance (401, 403, 200, missing/stale MFA and permission denial).

## Sanitized evidence
Default output file: `artifacts/p171-runtime-evidence.json`. Override with `P171_EVIDENCE_FILE` only to a path inside the repository. Evidence contains phase, timestamps, check labels, pass/fail statuses and HTTP status only. It does not include tokens, database URL, credentials, response bodies or secret values. File mode is `0600`.

## Source-only checks
```bash
pnpm verify:p171-integrated-runtime
pnpm test:p171-runtime-safety
```
These verify the safety contract only; they do not exercise PostgreSQL or HTTP.

## Failure handling
- A rejected target means stop and provision a correctly isolated disposable environment.
- A failed liveness check prevents database/API integration suites from running.
- Any failed suite means P171 is not runtime-passed. Preserve sanitized evidence and investigate; do not rerun against production.
- Do not promote gap statuses until all required runtime evidence is reproducible.
