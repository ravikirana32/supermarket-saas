# P381 — Migration rollback directory safety correction

## Delivered
- Moved all 18 rollback scripts that were previously located in the forward migration root into \`database/migrations/rollback/\`.
- This includes the P376, P378, P379 and P380 rollback scripts plus 14 pre-existing Section F rollback scripts.
- The API migration runner scans every \`.sql\` file in the migration root, and the release migration script scans ordered root-level migration names. Leaving rollback scripts in the root could cause operator-only rollback SQL to be executed as forward bootstrap migrations on a fresh database.
- Added a source contract that asserts the migration root contains no \`.rollback.sql\` files and all new rollback scripts remain in the operator-managed rollback directory.
- No forward migration content or checksum was changed.

## Operational rule
- Forward migrations only: \`database/migrations/YYYYMMDDNNNN-description.sql\`.
- Operator-managed rollback scripts: \`database/migrations/rollback/YYYYMMDDNNNN-description.rollback.sql\`.
- Never run rollback scripts as part of normal application bootstrap.

## Acceptance
- Added P381 rollback-location contract test. It is authored but not executed in this environment.
