# P131 — GR-07 Escalation Decision Hardening

## Objective
Close terminal escalation and repeat-event edge cases in the P130 incident responder workflow without changing the global gap register absent end-to-end evidence.

## Delivered
- Extracted deterministic, pure escalation decision helpers for maximum-count detection and ordered responder candidate selection.
- Removed the pre-claim maximum-count filter that could leave exhausted incidents overdue forever. Due incidents at or beyond the configured maximum now transition to an explicit uncovered state with a stable idempotency key.
- Preserved row locking and transactional event writes.
- Made rejection event keys stable per responder level and owner.
- Enforced active on-call schedule membership for manual assignment when the severity policy requires schedules.
- Added executable decision-contract and source-integration probes.

## Verification boundaries
The pure decision contract and source integration checks are runnable without PostgreSQL. Database migration execution, multi-worker race behavior, real role/schedule fixtures, full dependency builds and browser E2E remain in the final local validation window.

## Gap status
No global gap status promotion. GAP-108 remains PARTIAL. The master register remains 194 unique IDs: 79 OPEN, 82 PARTIAL, 31 RESOLVED and 2 DEFERRED.

## Next
P132 should address operator recovery workflow observability, including uncovered ageing, assignment/recovery metrics and actionable recovery queues, while retaining customer-dispatch separation.
