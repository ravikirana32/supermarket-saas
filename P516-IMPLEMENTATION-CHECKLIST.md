# P516 Implementation Checklist

- [x] Require verified recipient proof for delivery-based return requests.
- [x] Persist immutable request-to-proof link with driver and proof timestamp.
- [x] Add composite FK to exact delivery proof/delivery/tenant identity.
- [x] Enforce tenant RLS and append-only trigger.
- [x] Recheck linked proof and delivered state before return inspection completion.
- [x] Backfill legacy delivery returns with existing proof.
- [x] Display POD proof status in Superadmin.
- [x] Add source contract and update roadmap/gap register.
- [ ] Execute migration/rollback, PostgreSQL/RLS/API/build/browser acceptance.
