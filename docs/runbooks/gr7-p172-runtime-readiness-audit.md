# GR-07 P172 — Disposable Runtime Readiness Audit

## Safety boundary
Run only against a local/test disposable PostgreSQL database and a local/test API. The audit is read-only: it runs SELECT statements and never applies migrations. It refuses production-like and arbitrary remote targets. It does not enable provider production activation.

## Prerequisites
- Node.js 22 or newer.
- pnpm and repository dependencies installed.
- PostgreSQL `psql` client.
- Disposable database URL whose database name contains a delimited `test`, `tests`, `integration`, `sandbox` or `ci` token.
- Local/test API origin, e.g. `http://localhost:8080`.
- API liveness endpoint `/health/live` returns HTTP 200.

## Commands
Source contract checks:
```bash
pnpm verify:p172-runtime-readiness
pnpm test:p172-runtime-readiness
```

Run the read-only audit with secrets injected securely:
```bash
P172_READINESS_AUDIT=1 P172_RUNTIME_TARGET=disposable DATABASE_URL="$DISPOSABLE_DATABASE_URL" P171_API_ORIGIN="$DISPOSABLE_API_ORIGIN" pnpm audit:p172-runtime-readiness
```

Do not put credentials in command history or paste database URLs into logs. The script uses the password only in the `psql` process environment.

## What is checked
1. Node, pnpm and psql availability.
2. Root, API and Superadmin dependency directories.
3. Safe local/test database and API target.
4. Ordered transactional migration source files.
5. API `/health/live`.
6. PostgreSQL version and exact `schema_migrations` names/checksums.
7. Presence of `evidence_provider_governance`, `evidence_provider_approvals` and `evidence_provider_governance_events`.

## Evidence
Default file: `artifacts/p172-readiness-evidence.json`. Override `P172_EVIDENCE_FILE` only to a path inside the repository. Evidence contains sanitized status/reason codes and counts, not passwords, URLs, tokens or query result payloads. File permissions are `0600`.

Exit codes: 0 = READY, 2 = BLOCKED or FAIL. Do not proceed to P168/P169 integrated tests until all readiness checks pass. Do not resolve runtime gaps based on a BLOCKED audit.
