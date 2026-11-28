# GR7-05 Delivery Report — Pending POS Payment Expiry and Recovery

## Delivered
- Configurable pending POS payment reservation TTL (`POS_PENDING_PAYMENT_TTL_MINUTES`, default 15 minutes; bounded 1–120).
- Batch and non-batch POS reservations now persist their expiry.
- Dedicated worker scans active tenants and atomically cancels fully unpaid pending bills after expiry through `cancelPendingBill`.
- Cancellation releases normal and batch stock reservations, serial reservations, marks pending tenders failed and changes bill status to cancelled.
- Generic inventory reservation expiry skips POS bill reservations so it cannot orphan the bill/tender lifecycle.
- Partially-paid pending bills with expired stock reservations are retained in `billing.pending_payment_recovery_cases`, protected by forced tenant RLS and unique bill identity.
- Provider callbacks arriving after the stock reservation has expired are routed into the existing payment reconciliation queue instead of confirming a tender and attempting stock issue against an expired hold.
- Added list/filter and MFA-protected resolve/reject APIs for pending-payment recovery cases.
- Migration 053 adds the indexed expiry scan and recovery-case table.

## Gap changes
- GAP-095 and GAP-108 remain PARTIAL with expanded delivered scope. No gap status promoted to RESOLVED.

## Operational command
`pnpm pos:pending-payment-expiry-worker`

The worker uses `POS_PENDING_PAYMENT_POLL_MS` and `POS_PENDING_PAYMENT_BATCH_SIZE` for polling and batch size.

## Validation
- TypeScript syntax transpilation: PASS (changed services, routes, worker and contract tests).
- Documentation check and static release preflight: PASS.
- Migration wrapper/structure: PASS.
- PostgreSQL migration execution, forced RLS, concurrency, Vitest, semantic TypeScript typecheck and provider/API/Electron E2E: NOT RUN in this environment.

## Remaining
Provider-side payment timeout/refund automation, customer alerts, fully automated partial-tender recovery and live runtime acceptance remain outstanding.
