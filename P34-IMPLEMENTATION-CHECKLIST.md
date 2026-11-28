# P34 Implementation Checklist — GR7-10

- [x] Make refund-intent creation transaction-composable.
- [x] Preserve tenant-scoped refund idempotency advisory lock and replay fingerprint validation.
- [x] Preserve existing API call compatibility.
- [x] Preserve caller ownership of commit/rollback.
- [ ] Atomic exchange orchestration.
- [ ] Customer due tender capture and external-provider outbox.
- [ ] Customer refund settlement and confirmation workflow integration.
- [ ] Exchange journal and linked receipt.
- [ ] PostgreSQL RLS, rollback, concurrency and end-to-end tests.
