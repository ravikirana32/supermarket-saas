# P313 — Legacy marketplace saga review and safe disposition

## Scope
- Add an RLS-protected review queue for legacy marketplace parents failed by P301 recovery because durable checkout context is missing.
- Expose recorded child count, saga-step count and prior review disposition to authorized Superadmin operators.
- Add MFA-protected, idempotent review actions: escalate with evidence notes, or close as terminal failed only when no child order or saga step is recorded and the operator explicitly attests that external reconciliation found no orphan child order.
- Keep parent orders failed; do not fabricate checkout context, replay unknown carts, cancel child orders or dispatch refunds/transfers from this workflow.
- Persist append-only parent-order event evidence and a separate RLS-protected review record.

## Safety and deferred acceptance
- Cases with recorded child activity cannot be closed by this action and must use the existing saga compensation/reconciliation path or be escalated.
- User-run migration/rollback, PostgreSQL/RLS/concurrency, build/typecheck, automated test execution and Superadmin browser acceptance remain deferred.
