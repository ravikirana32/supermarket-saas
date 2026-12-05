# P611 — Dispute-to-chargeback journal outcome reconciliation

## Delivered
- Added dispute-originated integrity checks to the existing chargeback finance integrity projection.
- Finds terminal provider disputes with no corresponding terminal outbox event.
- Flags won disputes without a posted won-release journal and lost disputes without a posted lost-writeoff journal.
- Flags terminal financial events attached to nonterminal disputes or contradictory to provider outcome.
- Uses the existing tenant-scoped finance integrity endpoint; audit remains read-only.

## Validation
- Focused source regression contract authored, not executed.
- PostgreSQL/RLS/query-plan, API/UI, finance fixtures, TypeScript/build and provider acceptance remain owner-deferred.
- GAP-139 remains PARTIAL.
