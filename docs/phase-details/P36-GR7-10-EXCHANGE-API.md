# P36 — GR7-10 Exchange API

P36 adds `POST /billing/exchanges` to the advanced billing router. The route validates the return adjustment, replacement checkout and optional refund intent, checks that both legs use the same store, and injects the authenticated actor as supervisor approver. It requires billing adjustment, supervisor approval, checkout, terminal-use and refund-management permissions.

The route invokes P35 `createAtomicExchange`, so posting mutations remain composed in one tenant transaction. Child idempotency keys are derived from the exchange key. Contract tests cover same-store enforcement, deterministic child keys and the distinction between a pending refund intent and external settlement.

This is not end-to-end settlement completion. The route does not persist a parent exchange aggregate/fingerprint, does not enforce quote-to-post equivalence, and does not reconcile checkout tender amounts against customer-due/refund/even quote outcomes. The refund remains pending. No exchange receipt or live PostgreSQL/RLS/API/rollback/concurrency proof is included. GAP-101 remains PARTIAL.
