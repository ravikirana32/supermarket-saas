# P152 Implementation Checklist

- [x] Inspect P150 upload gateway and P151 evidence lifecycle contract.
- [x] Confirm no approved provider retrieval/delete API is present in the current source contract.
- [x] Add durable verification attempt schema.
- [x] Add configurable retention policy schema.
- [x] Add governed deletion request and append-only event schema.
- [x] Add independent SHA-256 retrieval contract and explicit unavailable states.
- [x] Enforce legal-hold, retention-expiry and two-distinct-approver rules in pure contract.
- [x] Add provider idempotency key for deletion.
- [x] Add contract probe and source verifier.
- [ ] Wire a production storage-provider adapter after its documented retrieval/delete API is supplied and approved.
- [ ] Apply/rollback migration against PostgreSQL and run concurrency/RLS tests.
- [ ] Run live object retrieval, missing-object, byte-mismatch and provider deletion tests.
- [ ] Run full API typecheck/build and Superadmin browser acceptance.
