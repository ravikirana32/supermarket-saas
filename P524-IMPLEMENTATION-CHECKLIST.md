# P524 Implementation Checklist

- [x] Add accepted exchange quote store queue.
- [x] Add exact per-line inspection with restock/dispose intent.
- [x] Enforce cumulative quantity not exceeding quote.
- [x] Require exact inspection completion across all requested lines.
- [x] Persist immutable attestation and append-only inspection evidence.
- [x] Add RLS, MFA-protected routes and Superadmin controls.
- [x] Block cancellation after inspection starts.
- [x] Add regression contract and update roadmap/gap register.
- [ ] Execute migration/rollback, PostgreSQL/RLS/concurrency, API/build/browser and inventory/payment acceptance.
