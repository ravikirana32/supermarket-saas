# P36 Delivery Report — GR7-10 Exchange API

Status: API ROUTE ADDED — END-TO-END EXCHANGE NOT ACCEPTED

## Scope and implementation
- Added `POST /billing/exchanges` to `billingAdvancedRouter`.
- Validates the exchange idempotency key, return adjustment payload, replacement checkout payload and optional pending refund intent with Zod.
- Requires adjustment, supervisor approval, checkout, terminal-use and refund-management permissions.
- Enforces that both exchange legs use the same store.
- Injects the authenticated user as the supervisor approver; callers cannot choose a different approver.
- Invokes `createAtomicExchange`, preserving the P35 shared tenant transaction and child idempotency keys.
- Added contract tests for same-store validation, child-key derivation and pending-vs-settled refund semantics.

## Limitations
- The route accepts caller-supplied return and replacement details; it does not bind the posted payload to a previously generated `quoteExchange` result.
- No durable exchange aggregate/fingerprint table or exchange receipt was added. Child idempotency protects the return and checkout legs, but there is no persisted parent-level replay record.
- Refund creation is optional and remains pending; no payment-provider/cash settlement is executed by this route.
- The replacement checkout must be fully tendered according to existing checkout rules; due/refund/even settlement reconciliation against the quote remains outstanding.
- No live PostgreSQL, RLS, API integration, rollback fault-injection or concurrency tests were run.

## Gap status
GAP-101 remains PARTIAL. Counts unchanged: 194 unique gaps; 79 OPEN, 82 PARTIAL, 2 DEFERRED, 31 RESOLVED (163 outstanding).
