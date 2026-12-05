# Commerce dispute evidence reconciliation worker runbook

## Purpose
Poll pending/unknown provider evidence submissions for commerce order disputes and reconcile the exact provider dispute/submission identity. The worker calls the same tenant-scoped, lease-fenced service as the MFA-protected operator action. Provider lookup is read-only; it never resubmits evidence or invents a provider outcome.

## Configuration
- `COMMERCE_DISPUTE_EVIDENCE_RECONCILIATION_POLL_MS`: default 30000 ms, clamped to 5000–300000 ms.
- `COMMERCE_DISPUTE_EVIDENCE_RECONCILIATION_BATCH_SIZE`: default 25, clamped to 1–100 per tenant.
- `REFUND_DISPUTE_EVIDENCE_SUBMISSION_ADAPTERS_JSON`: existing provider adapter map with HTTPS base URL, bearer token and status mappings.
- Database connection and provider-operation governance use the existing API worker environment.

## Start
```sh
pnpm commerce:dispute-evidence-reconciliation-worker
```
Single pass:
```sh
pnpm commerce:dispute-evidence-reconciliation-worker -- --once
```

## Monitoring
- Worker stdout reports checked, accepted, rejected, pending, unknown and failed counts.
- Inspect Superadmin commerce disputes for submission status/history.
- Inspect reconciliation due time, last reconciliation time/error, attempts and lease expiry.
- Automatic polling stops after ten attempts; records remain available for authorized manual review.

## Safety
- Only records with provider submission references are polled; missing references remain manual review.
- Two-minute tenant-scoped lease and owner token prevent overlapping manual/worker lookups.
- Capped backoff stops automatic polling after ten attempts.
- Worker performs provider.read through P212 governance. It never performs provider.write or resends evidence.
- Never change provider submission references or status directly in SQL.

## Acceptance
Test migration/rollback, tenant RLS, concurrent worker instances, manual/worker overlap, expired lease recovery, provider timeout, 404 and accepted/rejected/pending responses in staging. Confirm append-only history and exact provider identity. Provider and finance sign-off remain required before production.
