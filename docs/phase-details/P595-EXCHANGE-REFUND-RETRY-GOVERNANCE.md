# P595 — Exchange refund retry governance

## Delivered
- Added durable next-attempt, last-attempt and retry-policy version fields to exchange settlement refunds.
- Background worker honors next-attempt time and existing minimum age before selecting a refund.
- Provider dispatch applies capped exponential backoff.
- After ten dispatch attempts, unresolved work moves to manual_review with an explicit retry-limit error; definitive provider rejection also moves to manual_review.
- Store Admin displays next retry and last attempt timestamps alongside stale count and provider error.
- Added migration/rollback and focused regression contract.

## Validation
- Contract authored, not executed.
- Migration/rollback, PostgreSQL/RLS, worker concurrency, TypeScript/build/browser, finance and Razorpay sandbox acceptance remain owner-deferred.
- GAP-211 remains PARTIAL.
