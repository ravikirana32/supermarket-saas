# P408 — Partial opening-stock cost coverage backfill

## Delivered
- Extended the existing governed opening-stock cost seed workflow to support partially costed stock positions.
- For each stock or batch position, the service locks the on-hand balance, sums remaining costed layer quantity and calculates the exact uncosted on-hand remainder.
- A seed line must equal that remainder exactly. Existing same-currency layers are preserved and only the missing quantity receives a new opening-balance layer.
- Mixed-currency positions, existing layers exceeding on-hand, mismatched input currency and already fully costed positions are rejected for review rather than silently blended.
- Existing immutable opening-cost document, journal posting and P404 moving-average refresh trigger continue to apply. Store Admin guidance now explains the partial backfill contract.

## Boundaries
- This seeds only currently uncosted on-hand quantity using governed source-cost evidence. It does not invent historical unit costs or rewrite historical issue/COGS movements.
- Historical movement reconstruction, finance sign-off and local PostgreSQL/RLS/concurrency/build/browser acceptance remain owner-deferred.

## Acceptance
- Added scripts/p408-partial-opening-stock-cost-backfill-contract.test.mjs and a root test command. The contract is authored but not executed in this environment.
