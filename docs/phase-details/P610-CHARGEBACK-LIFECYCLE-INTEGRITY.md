# P610 — Chargeback reserve and terminal-outcome integrity audit

## Delivered
- Extended the existing chargeback posting integrity projection with a tenant-correlated reserve outbox join.
- Flags terminal posting rows with no reserve event.
- Flags terminal financial postings marked posted before their reserve event is posted.
- Flags reserve/terminal amount or currency mismatches.
- Flags contradictory won-release and lost-writeoff outbox entries for one dispute.
- Keeps the audit read-only; no automated repair or provider outcome inference is performed.

## Validation
- Focused source regression contract authored, not executed.
- PostgreSQL/RLS/query-plan, API/UI, finance fixtures, TypeScript/build and provider acceptance remain owner-deferred.
- GAP-139 remains PARTIAL.
