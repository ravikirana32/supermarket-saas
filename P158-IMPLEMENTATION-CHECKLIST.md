# P158 Implementation Checklist

- [x] Add provider-neutral upload method to runtime adapter contract
- [x] Validate object key, payload size/type and content type
- [x] Apply bounded timeout/retry and normalize upload failures
- [x] Require exact object-key and byte-count upload receipt
- [x] Add fake-adapter upload for tests only
- [x] Add sandbox lifecycle certification (health/upload/retrieve/hash/size/delete/repeat-delete)
- [x] Add contract probe, source verifier and release-preflight checks
- [x] Update docs, manifests and cumulative release
- [ ] Provider-specific SDK/API integration (provider not selected)
- [ ] Real secret-manager and sandbox acceptance
- [ ] PostgreSQL/API/MFA/RBAC/browser acceptance
