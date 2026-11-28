# GR-07 P167 — Governance Negative-Path & Dual-Control Runbook

## Source contract checks
From repository root:
```bash
pnpm test:p167-governance-negative-path
pnpm verify:p167-governance-negative-path
```

The contract probe uses a deterministic in-memory adapter and does not connect to a database.

## Disposable PostgreSQL follow-up
1. Create a fresh disposable PostgreSQL database. Do not use production or shared staging.
2. Configure `DATABASE_URL` only in a local secret-safe environment.
3. Apply the committed migrations using the migration runner.
4. Run the P162 opt-in PostgreSQL integration suite:
```bash
P162_EVIDENCE_PROVIDER_PG_INTEGRATION=1 pnpm --dir backend/api test:p162-evidence-provider-postgres
```
5. Add P167 integration cases for:
   - missing provider revoke: stable not-found result and zero row/audit mutations;
   - existing provider revoke: one atomic state change, approval clear and audit append;
   - concurrent approvals: provider row lock serializes two distinct authorized roles;
   - same actor and same role duplicate rejection;
   - audit chain sequence/hash continuity after concurrent operations.
6. Run authenticated HTTP tests with dedicated disposable test identities and verify no-token, no-permission, missing-MFA and expired-MFA denials.
7. Run Superadmin acceptance using test accounts only; retain sanitized request IDs, statuses and screenshot references.

## Safety
Never paste bearer tokens, MFA secrets, database URLs, secret values or raw credential references into reports. Do not enable production traffic. Do not promote runtime gaps without reproducible evidence.
