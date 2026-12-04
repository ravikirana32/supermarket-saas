# P588 Implementation Checklist

- [x] Serialize provider reference consumption with transaction advisory lock.
- [x] Reject confirmed provider reference reuse.
- [x] Reject multiple confirmed attempts per settlement.
- [x] Add partial unique database indexes.
- [x] Add historical duplicate preflight and rollback.
- [x] Add focused regression contract and update roadmap/gap register.
- [ ] Execute migration/rollback, PostgreSQL concurrency, API/build/browser and Razorpay sandbox acceptance.
