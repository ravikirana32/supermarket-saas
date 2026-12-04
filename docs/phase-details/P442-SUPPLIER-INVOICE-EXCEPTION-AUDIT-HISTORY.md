# P442 — Supplier invoice exception audit history visibility

## Delivered
- Extended the existing tenant-scoped supplier invoice match exception list query with the latest 100 immutable event records per exception.
- Event payloads include event ID, actor user ID, event type, metadata and timestamp. The event query is constrained by both tenant ID and exception ID.
- Store Admin displays opening and subsequent review events, including decision, actor, timestamp and review note/backfill marker, before finance users take another action.
- Existing review permissions, MFA requirements, separation of duties, accepted-terminal behavior and payment gates are unchanged.

## Validation
- Added `backend/api/scripts/p442-supplier-invoice-exception-history-contract.test.mjs`.
- Contract test is authored; it was not executed in this environment.
- PostgreSQL query execution, RLS isolation, TypeScript/build and browser acceptance remain owner-deferred.
- GAP-204 remains PARTIAL for government issuer verification and official eTDS/FVU filing. No gap status promotion is claimed.
