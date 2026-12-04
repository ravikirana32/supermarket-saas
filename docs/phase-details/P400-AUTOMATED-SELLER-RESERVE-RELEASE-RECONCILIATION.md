# P400 — Automated seller reserve release reconciliation

## Delivered
- Extended the existing marketplace Razorpay reconciliation worker to process seller reserve release requests in approved, dispatching, outcome-unknown and pending states.
- The worker first checks the source payment's transfer list for a previously accepted transfer when the outcome is ambiguous. If no transfer exists, it retries with the same persisted Razorpay idempotency key.
- The release service still validates source payment, recipient Linked Account, amount, currency and reserve/request notes. A reserve is marked released only after provider status is processed.
- Added `MARKETPLACE_SELLER_RESERVE_RELEASE_WORKER_USER_ID` for a dedicated platform service user with marketplace route read/manage permissions. The worker cannot create or approve release requests and does not bypass maker-checker approval.
- Worker output now includes release requests examined, processed, pending and failed.

## Boundaries
- The worker setting is optional. Without it, Superadmin can manually reconcile release requests.
- Provider sandbox, live Linked Account verification, accounting journal mapping, local worker/database concurrency, build/typecheck/tests and browser acceptance remain owner-deferred.

## Acceptance
- Added `scripts/p400-marketplace-reserve-release-worker-contract.test.mjs` and a root test command. The contract is authored but not executed in this environment.
