# P528 Implementation Checklist

- [x] Restrict compensation recovery to compensation-required batches.
- [x] Discover all active inventory reservations linked to the exchange quote.
- [x] Retry idempotent releases and update exchange reservation links.
- [x] Preserve compensation-required state while any hold remains.
- [x] Add MFA-protected store endpoint and source contract.
- [x] Update roadmap and gap register.
- [ ] Execute interruption/compensation concurrency tests and local database/build/store acceptance.
