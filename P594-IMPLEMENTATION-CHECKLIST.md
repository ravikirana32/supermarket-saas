# P594 Implementation Checklist

- [x] Add tenant-scoped settlement refund dispatch lease table with forced RLS.
- [x] Acquire/reclaim lease before provider operation.
- [x] Reject concurrent active lease attempts.
- [x] Release only matching lease token in finally.
- [x] Skip active leases in reconciliation worker.
- [x] Add rollback, focused contract and update Section F docs.
- [ ] Execute migration/RLS, multi-worker concurrency, API/build/browser and Razorpay sandbox acceptance.
