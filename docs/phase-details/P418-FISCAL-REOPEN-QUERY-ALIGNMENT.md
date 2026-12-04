# P418 — Fiscal reopen request schema alignment

## Delivered
- Corrected the P417 review query to select only columns defined by the reopen-request migration. The review decision is represented by the persisted `status` column; no separate `decision` column exists.
- Added a regression contract for the request schema/query alignment.

## Validation
- Test authored but not executed. PostgreSQL migration, API and concurrency validation remain owner-deferred.
