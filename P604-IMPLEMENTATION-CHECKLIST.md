# P604 Implementation Checklist

- [x] Add provider dispute snapshot timestamp freshness predicate.
- [x] Persist stale snapshots as immutable provider events with an ignored note.
- [x] Prevent stale status/evidence-deadline/latest-event mutations.
- [x] Suppress stale chargeback posting and marketplace recovery side effects.
- [x] Preserve exact replay and payload-conflict checks.
- [x] Add unit tests and source regression contract.
- [x] Update roadmap, tracker, Section F kickoff, continuation state and gap register.
- [ ] Execute tests, PostgreSQL/webhook concurrency, provider integration, build and browser acceptance locally.
