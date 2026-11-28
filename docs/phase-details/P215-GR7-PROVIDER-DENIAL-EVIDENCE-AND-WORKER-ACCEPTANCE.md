# P215 — GR-07 Provider Denial Evidence and Worker Acceptance

## Delivered
- P212 provider-operation executor now records every preflight denial to a separate append-only P215 event table before returning the original denial to the caller.
- Denial evidence includes tenant, provider code, actor, action, normalized endpoint origin when available, sanitized denial code and minimal diagnostic details.
- The existing operation-history API now merges executed operations and denied attempts, exposing DENIED with zero duration and the denial code.
- Added forced-RLS and immutable-table migration/rollback.
- Added repository tests for emergency denial persistence, failed-operation evidence and combined history, plus six static worker/service gate-wiring tests.
- Corrected dispute polling so the gate remains held through fetch, bounded response read and JSON validation, not just until response headers arrive.

## Verification
Nine tests are authored; not executed. Migration is not applied. The P213 disposable PostgreSQL suite, application repository tests, worker typechecks/builds and provider sandbox tests remain pending.

## Security notes
- Context validation failures that lack a trustworthy tenant/provider/action identity are rejected before audit insertion; they must not be logged under an inferred tenant.
- Database failures while writing denial evidence fail the transaction closed; the original outbound request is never attempted.
- Provider error bodies and secrets are not persisted in denial details.

**Readiness: BLOCKED.**
