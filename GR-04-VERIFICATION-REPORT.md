# GR-04 Verification Report — GR4-01

| Check | Result | Evidence |
|---|---|---|
| Source files and routes added | PASS | stocktake-service.ts and inventory routes |
| Tenant isolation schema | SOURCE REVIEW | forced RLS and tenant composite FKs in migration 042 |
| Transactional variance posting | SOURCE REVIEW | finalizeStocktake transaction |
| Stale snapshot rejection | SOURCE REVIEW | compares current on-hand to snapshot |
| Protected quantity guard | SOURCE REVIEW | reserved + damaged + quarantined lower bound |
| Contract tests added | PASS (authored) | stocktake-contract.test.ts |
| TypeScript typecheck | BLOCKED | environment missing `@types/node` |
| PostgreSQL migration execution | NOT RUN | PostgreSQL service unavailable |
| RLS/concurrency/API integration | NOT RUN | requires provisioned database and dependencies |

Source review is not equivalent to runtime verification. GR-04 is not closed.

| Reservation fulfillment/expiry source | SOURCE REVIEW | inventory service, route and worker script |
| Changed TypeScript syntax transpilation | PASS | 6 changed TypeScript files transpiled without syntax diagnostics |
| Full semantic TypeScript check | BLOCKED | missing `@types/node` / installed dependencies |

| Adjustment governance source | SOURCE REVIEW | policy, request lifecycle, separation of duties and immutable decision history |
| Movement idempotency fingerprints | SOURCE REVIEW | core movement, transfer and reservation paths compare SHA-256 fingerprints |
| Adjustment request tests | PASS (authored) | threshold, approver separation and payload fingerprint contract tests added |
| Migration 043 execution | NOT RUN | PostgreSQL runtime unavailable |

| POS/commerce stock ledger fingerprint coverage | SOURCE REVIEW | billing and commerce stock hold, issue, cancellation, fulfilment and return movements persist deterministic fingerprints |

| Transfer reconciliation source | SOURCE REVIEW | partial receipt, damaged/lost accounting, idempotency, outstanding guards and tenant event ledger |
| Transfer API contract tests | AUTHORED | static contract assertions added; execution awaits dependencies |
| Migration 044 execution | NOT RUN | PostgreSQL runtime unavailable |
| Atomic stock posting + transfer state | NOT COMPLETE | stock posting and transfer event/state updates are separate transactions; retry/idempotency protects replay but crash-window recovery remains open |
| Full typecheck / integration / concurrency | BLOCKED / NOT RUN | dependency types and PostgreSQL services unavailable |

| Batch propagation source | SOURCE REVIEW | batch IDs flow through put-away, transfer dispatch/receipt, partial reconciliation and stock movement ledger |
| Batch availability source | SOURCE REVIEW | FEFO excludes reserved, damaged and quarantined batch quantities |
| Quality inspection source | SOURCE REVIEW | quality-required receipt lines defer stock posting; accepted stock posts after inspection; rejected quantity is retained in inspection history |
| Inspection idempotency | SOURCE REVIEW | inspection idempotency key is fingerprint-bound; stock posting uses a deterministic derived key for replay recovery |
| Migration 045 execution | NOT RUN | PostgreSQL runtime unavailable |
| Runtime/RLS/concurrency/E2E | NOT RUN | local services and dependencies unavailable |

## GR4-06 source verification
| Area | Result | Evidence |
|---|---|---|
| Durable outbox schema | SOURCE REVIEW | Tenant-scoped table, forced RLS, idempotency fingerprint and append-only attempt audit |
| Retry/recovery | SOURCE REVIEW | `FOR UPDATE SKIP LOCKED`, bounded exponential retry, stale lease reclaim and dead-letter/manual retry |
| GRN/quality inspection | SOURCE REVIEW | Outbox insert shares transaction with receipt posting or inspection record |
| Pick/put-away/transfer | SOURCE REVIEW | Stock operations use outbox; final domain state and outbox completion share a transaction |
| Operational APIs/UI | SOURCE REVIEW | Warehouse dashboard, outbox summary/retry routes and admin control tower |
| TypeScript syntax | PASS | Changed TS/TSX sources transpile without syntax diagnostics |
| PostgreSQL migration 046 | NOT RUN | No PostgreSQL client/service in this environment |
| RLS/concurrency/failure injection/E2E | NOT RUN | Runtime services/dependencies unavailable |

**Release gate:** GR-04 source implementation is delivered, but GR-04 is not declared fully verified or closed until PostgreSQL migrations, cross-tenant RLS, concurrent duplicate operations, outbox crash recovery and end-to-end workflows pass in CI or the user's runtime.

## Optional PostgreSQL integration harness

Added `backend/api/src/warehouse-ops/warehouse-ops-postgres.integration.test.ts`. It runs only when all of the following are configured:
- `DATABASE_URL` points to a dedicated test database with migrations applied.
- `WAREHOUSE_TEST_TENANT_A` and `WAREHOUSE_TEST_TENANT_B` are distinct existing tenant UUIDs.
- The database connection uses the normal application role (not a superuser or BYPASSRLS role), so forced RLS is actually exercised.

Run with:

```bash
pnpm --filter @supermarket/api test -- warehouse-ops-postgres.integration.test.ts
```

The suite covers concurrent same-key enqueue, payload mismatch rejection, stale lease recovery and cross-tenant outbox visibility. It was added but not executed in this environment.

## GR4-07 source verification
| Area | Result | Evidence |
|---|---|---|
| Outbox lease fencing | SOURCE REVIEW | Current `locked_by` and `attempts` are checked under row lock before domain finalization; completion/retry writes are conditional on the same lease |
| Stale worker behavior | SOURCE REVIEW | Lost lease returns `lease_lost` and cannot overwrite current owner state or append a retry outcome |
| Inventory RLS acceptance coverage | AUTHORED | Integration suite enumerates tenant-owned inventory tables, checks ENABLE/FORCE RLS and tenant policy, then checks cross-tenant visibility |
| Tenant-composite FK coverage | AUTHORED | Integration suite inspects composite tenant FK definitions on stock balances, movements, reservations and stocktake lines |
| Stale lease fencing test | AUTHORED | Integration suite verifies a previous owner/attempt cannot complete a reclaimed item |
| TypeScript syntax | PASS | Changed warehouse service and PostgreSQL integration test transpile without syntax diagnostics |
| PostgreSQL integration execution | NOT RUN | No configured test database, `psql` or Docker runtime available |
| Full semantic typecheck | BLOCKED | Workspace dependencies and `@types/node` are not installed in this execution environment |

**GR-04 remains open for runtime acceptance.** GAP-046 and GAP-057 are not promoted to RESOLVED without live database evidence.


## GR4-08 verification update
| Area | Result | Evidence |
|---|---|---|
| PostgreSQL fixture validation | SOURCE REVIEW | Configured suite asserts valid, distinct tenant UUIDs; with DATABASE_URL present, missing fixtures fail setup |
| Concurrent outbox claim | AUTHORED | Parallel worker calls against one outbox item assert exactly one claim and one persisted attempt |
| Static contract assertions | SOURCE REVIEW | Contract suite asserts lease fencing guards and presence of new database acceptance cases |
| Exhausted stale lease | AUTHORED | Integration case asserts dead-letter transition and append-only dead-letter attempt row |
| Test execution | NOT RUN | PostgreSQL service and package-manager dependencies are unavailable in this environment |

These are authored acceptance tests, not passing runtime results. GAP-046 and GAP-057 remain PARTIAL and GR-04 remains open.


## GR4-09 verification update
| Area | Result | Evidence |
|---|---|---|
| Receipt finalization failure injection | AUTHORED | PostgreSQL integration case supplies a non-existent PO line so domain finalization fails after claim |
| Failure transaction behavior | AUTHORED | Asserts no completed timestamp/success attempt, lease release, pending status and retry attempt |
| Static regression assertion | ADDED | Contract test checks the failure-injection scenario and retry outcome |
| PostgreSQL execution | NOT RUN | No configured migrated PostgreSQL test database in this environment |
| TypeScript semantic check | BLOCKED | Workspace dependencies and `@types/node` unavailable |

This increment adds executable acceptance coverage but is not runtime evidence. GAP-046 and GAP-057 remain PARTIAL; GR-04 remains IN PROGRESS.

## GR4-10 verification update
| Area | Result | Evidence |
|---|---|---|
| Inventory forced RLS catalog coverage | SOURCE REVIEW | Integration suite now includes ordinary and partitioned inventory tables with tenant columns |
| Tenant-composite foreign keys | SOURCE REVIEW | Assertions compare actual local/referenced column arrays and require tenant_id on both sides of a multi-column FK |
| Outbox payload immutability | AUTHORED | Integration test attempts a payload update and expects the database immutability trigger to reject it |
| Attempt history append-only behavior | AUTHORED | Integration test inserts a started attempt then attempts mutation and expects the append-only trigger to reject it |
| TypeScript syntax | PASS | PostgreSQL integration test transpiles without syntax diagnostics |
| PostgreSQL execution | NOT RUN | No configured migrated PostgreSQL integration database in this environment |

GR4-10 improves the quality of the acceptance tests; it does not establish runtime evidence. GAP-046 and GAP-057 remain PARTIAL and GR-04 remains IN PROGRESS.


## GR4-11 verification update
| Area | Result | Evidence |
|---|---|---|
| Concurrent same-tenant key / payload conflict | AUTHORED | Integration case races two payloads under one tenant/key and asserts one success plus one idempotency conflict |
| Cross-tenant idempotency key namespace | AUTHORED | Integration case uses the same key for two tenants and asserts separate rows |
| TypeScript syntax | PENDING | Re-run available syntax validation in this environment |
| PostgreSQL execution | NOT RUN | No dedicated migrated PostgreSQL database configured |

No gap status is promoted. GAP-046 and GAP-057 remain PARTIAL; GR-04 remains IN PROGRESS.


## GR4-12 verification update
| Area | Result | Evidence |
|---|---|---|
| Receipt replay race | SOURCE REVIEWED | Second prior-posting lookup now compares receipt-line ID and request fingerprint while holding the idempotency advisory lock |
| Put-away completed replay | SOURCE REVIEWED | Existing outbox request fingerprint is compared with the expected stock-transfer/finalization payload before replay response |
| Pick replay | SOURCE REVIEWED | Replayed requests continue through shared outbox fingerprint validation |
| Contract regression assertions | AUTHORED | Assertions verify both locked replay fingerprint checks |
| TypeScript/Vitest execution | NOT RUN | pnpm and project dependencies are unavailable in this environment |
| PostgreSQL concurrency execution | NOT RUN | No dedicated migrated PostgreSQL database is configured |

No gap status is promoted. GAP-046 and GAP-057 remain PARTIAL; GR-04 remains IN PROGRESS.


## GR4-13 verification update
| Area | Result | Evidence |
|---|---|---|
| Receipt expected-quantity concurrency guard | SOURCE CONTRACT ADDED | Asserts receipt-line `FOR UPDATE`, idempotency advisory lock and atomic expected-quantity ceiling |
| Put-away pending quantity reservation | SOURCE CONTRACT ADDED | Asserts receipt-line lock and completed plus pending quantity accounting |
| Pick/put-away task transitions | SOURCE CONTRACT ADDED | Asserts task row locks and explicit processing transitions |
| Transfer receipt quantity reservation | SOURCE CONTRACT ADDED | Asserts transfer row lock and SQL bound across received/damaged/lost/pending quantities |
| Vitest execution | NOT RUN | Workspace dependencies/Vitest unavailable in this environment |
| PostgreSQL execution | NOT RUN | No dedicated migrated PostgreSQL integration database configured |

GR4-13 adds static regression protection, not runtime proof. GAP-046 and GAP-057 remain PARTIAL; GR-04 remains IN PROGRESS.


## GR4-14 verification update
- Source change: transfer dispatch now conditionally transitions only an `approved` transfer and checks the affected row before enqueuing stock issue.
- Added contract checks for dispatch/cancel transition predicates and reconciliation quantity/fingerprint wiring.
- Static documentation and migration preflight are rerun for this cumulative delivery.
- PostgreSQL/Vitest execution remains unavailable in this environment; no runtime pass is claimed. GAP-046 and GAP-057 remain PARTIAL.
