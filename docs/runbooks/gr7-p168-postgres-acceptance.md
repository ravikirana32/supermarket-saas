# GR-07 P168 PostgreSQL Acceptance Runbook

## Safety requirements
- Use a newly provisioned disposable PostgreSQL database, never production or a customer database.
- Database name must clearly contain a bounded marker such as `test`, `integration`, `sandbox` or `ci`; production-like names are rejected.
- Apply the repository migrations using the reviewed migration runner.
- Provision the dedicated `platform_security` and `platform_operations` roles in the disposable test identity store.
- Do not put credentials in command history, logs or evidence artifacts.

## Command
From repository root:

```bash
P168_EVIDENCE_PROVIDER_PG_INTEGRATION=1 P168_EVIDENCE_PROVIDER_PG_TARGET=disposable DATABASE_URL="$DISPOSABLE_DATABASE_URL" pnpm --dir backend/api test:p168-evidence-provider-postgres
```

The database URL must be supplied through a secure environment mechanism. Do not substitute a production URL. The suite checks the database name again before connecting.

## Source verifier
```bash
pnpm --dir backend/api verify:p168-evidence-provider-postgres
```

## Evidence to retain
- Sanitized test output and timestamp.
- Migration ledger verification output.
- Database name only (never connection URL or password).
- Counts and assertions for unknown-provider no-mutation, approvals and audit chain.
- Failure logs with tokens, secrets, provider credentials and personal data redacted.

## Separate acceptance still required
Run authenticated HTTP tests for unauthenticated requests, missing/expired/recent MFA, missing/sufficient platform permissions, and role separation. Then run Superadmin browser workflows. P168 does not claim these were executed.
