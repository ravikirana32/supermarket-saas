# P153 Implementation Checklist

- [x] Inspect P152 baseline routes, lifecycle schema, evidence storage adapter and Superadmin app.
- [x] Add lifecycle inventory endpoint and active policy visibility.
- [x] Add bounded retention policy configuration.
- [x] Add explicit provider-not-configured retrieval verification attempts.
- [x] Add legal-hold and expiry-gated deletion request workflow.
- [x] Add requester-excluded, two-distinct-approver workflow.
- [x] Add provider-deferred execution endpoint with immutable audit event.
- [x] Add Superadmin lifecycle tab and controls.
- [x] Add P153 contract probe and source verifier.
- [ ] PostgreSQL migration apply/rollback, route integration, RLS and concurrency.
- [ ] Live provider read/delete adapter tests after approved provider API contract.
- [ ] Browser E2E and full semantic TypeScript/build.
