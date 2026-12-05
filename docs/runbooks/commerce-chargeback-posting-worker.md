# Commerce chargeback posting worker runbook

## Purpose
Continuously process due commerce chargeback reserve, won-release and lost-writeoff journal postings. The worker delegates to the existing tenant-scoped, idempotent posting service, which uses row locks, two-minute lease fencing, prerequisite ordering, capped retry backoff and ten-attempt dead-lettering.

## Configuration
- `COMMERCE_CHARGEBACK_POSTING_POLL_MS`: optional poll interval; default 5000 ms, clamped to 1000–60000 ms.
- `COMMERCE_CHARGEBACK_POSTING_BATCH_SIZE`: optional per-tenant batch size; default 50, clamped to 1–100.
- Database connection and tenant context use the existing API worker environment. No provider credentials are needed for journal posting itself.

## Start
From the repository root:

```sh
pnpm commerce:chargeback-posting-worker
```

From `backend/api`:

```sh
npm run commerce:chargeback-posting-worker
```

Run one bounded pass:

```sh
pnpm commerce:chargeback-posting-worker -- --once
```

## Monitoring
- Worker stdout reports examined, posted, blocked, failed, skipped and tenant-error totals.
- Worker stderr reports bounded tenant-level errors; secrets and provider payloads are not logged.
- Inspect `GET /finance/chargebacks` for posting status, attempts, retry timing, last error and lease expiry.
- Inspect `GET /finance/chargebacks/integrity` for journal and dispute/outbox lifecycle findings.
- Dead-lettered items require finance review and the existing MFA-protected manual retry action. Do not reset attempts directly in SQL.

## Safety
- The worker processes active tenants independently and continues after a tenant-specific failure.
- Multiple worker instances rely on existing row locks and lease tokens to prevent duplicate concurrent posting.
- Terminal postings wait until their reserve journal is posted; dependency-blocked work does not consume its retry budget.
- Provider webhooks remain authoritative for won/lost dispute outcomes. The worker never invents a provider result or changes dispute status.
- Stop the worker and escalate finance integrity findings rather than editing posted journals.

## Acceptance still required
Run in staging with PostgreSQL/RLS, multiple worker instances, seeded reserve/won/lost disputes, blocked prerequisites, expired leases, transient journal failures and dead-letter recovery. Verify journal balances and idempotency, then obtain finance and provider-owner approval before production enablement. GitHub source delivery does not certify provider credentials, statutory accounting or production operations.
