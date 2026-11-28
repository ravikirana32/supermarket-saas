# P95 Verification Report — GR-07 Late Capture Refund Liability

| Check | Result |
|---|---:|
| Late capture recovery contract probe | 9/9 PASS |
| P95 source verification | 8/8 PASS |
| Changed TypeScript/TSX syntax transpilation | 4/4 PASS |
| Root/API package JSON parse | PASS |
| Migration static assertions | 7/7 PASS |

## Changed TypeScript files syntax-checked
- `backend/api/src/billing/service.ts`
- `backend/api/src/billing/routes.ts`
- `backend/api/src/billing/late-capture-recovery-contract.ts`
- `apps/pos-desktop/src/renderer/pos-app.tsx`

## Not run — deferred final validation
- Dependency-backed full TypeScript typecheck/build and Vitest suite.
- PostgreSQL migration 079 execution, forced RLS and cross-tenant isolation.
- Callback/worker concurrency, duplicate event replay and transaction rollback.
- Provider sandbox and signed callback certification.
- Refund dispatch/confirmation and full POS/inventory/finance/customer E2E.

## Financial safety checks
- Only the signed callback path can create the liability record.
- Provider status snapshots alone cannot create a liability or settle a payment.
- The obligation is idempotent per tenant/reconciliation case and provider event.
- The liability path does not update tender/bill status, issue stock or post a sales journal.
- The operator API is read-only and requires `billing.payment.reconcile`.

## Final archive results
- P94 baseline retention: 714/714 paths retained.
- P95 cumulative ZIP: 722 entries; 1.337 MB (1.275 MiB).
- Root manifest: 720/720 entries PASS.
- GR-07 manifest: 586/586 entries PASS.
- Migration static assertions: 7/7 PASS.
