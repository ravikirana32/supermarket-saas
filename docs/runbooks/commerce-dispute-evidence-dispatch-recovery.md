# Commerce dispute evidence dispatch recovery

The submit service records `dispatching` before provider I/O. A crash can strand that row. This worker moves rows older than the configured stale threshold to `unknown`, records an append-only event and exposes the outcome for manual provider review.

**Safety:** it never resends. The adapter contract does not declare idempotency-key deduplication or lookup-by-idempotency-key, and the original request body is not immutably snapshotted. A dispatch may already have reached the provider; automatic replay could duplicate evidence.

Configuration:
- `COMMERCE_DISPUTE_EVIDENCE_DISPATCH_RECOVERY_POLL_MS`: 10,000–300,000; default 60,000.
- `COMMERCE_DISPUTE_EVIDENCE_DISPATCH_RECOVERY_BATCH_SIZE`: 1–200; default 50.
- `COMMERCE_DISPUTE_EVIDENCE_DISPATCH_STALE_MINUTES`: 2–120; default 10.

Run from `backend/api`:
```sh
npm run commerce:dispute-evidence-dispatch-recovery-worker -- --once
npm run test:commerce-dispute-evidence-dispatch-recovery-contract
```

Operator: inspect tenant/dispute and local idempotency key, confirm receipt in provider portal/logs, then use the approved manual reconciliation workflow. Do not mutate/replay the original dispatch. If provider confirms no receipt, initiate a separately reviewed fresh submission.

Apply/rollback, PostgreSQL RLS/concurrency, build, Superadmin visibility and provider manual-review acceptance remain owner validation gates.
