# P610 Implementation Checklist

- [x] Extend chargeback integrity projection with reserve outbox correlation.
- [x] Detect terminal postings with no reserve outbox.
- [x] Detect posted terminal outcomes whose reserve is not posted.
- [x] Detect reserve/terminal amount or currency mismatches.
- [x] Detect contradictory won/lost terminal financial outcomes.
- [x] Keep the audit read-only and tenant-scoped.
- [x] Add focused source regression contract.
- [x] Update roadmap, phase tracker, Section F kickoff, continuation state and master gap register.
- [ ] Execute PostgreSQL/RLS, API/UI, finance, build and provider acceptance locally.
