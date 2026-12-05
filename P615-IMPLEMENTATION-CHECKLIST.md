# P615 Implementation Checklist

- [x] Require an 8–500 character reason for dead-lettered chargeback retry.
- [x] Record actor, prior attempt count, reason and timestamp in an append-only event.
- [x] Commit the retry event atomically with the outbox requeue.
- [x] Enforce tenant RLS and immutable retry history.
- [x] Expose retry count and latest review evidence in the Superadmin queue.
- [x] Add migration/rollback and focused source regression contract.
- [x] Update roadmap, phase tracker, Section F kickoff, continuation state and master gap register.
- [ ] Execute migration/rollback, PostgreSQL/RLS, API/build/browser and finance acceptance locally.
