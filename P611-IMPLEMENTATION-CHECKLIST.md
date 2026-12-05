# P611 Implementation Checklist

- [x] Audit commerce disputes directly so missing outbox events are discoverable.
- [x] Detect won disputes without a posted release journal.
- [x] Detect lost disputes without a posted write-off journal.
- [x] Detect terminal postings on nonterminal disputes.
- [x] Detect provider/financial outcome contradictions.
- [x] Expose findings through the existing tenant-scoped integrity endpoint.
- [x] Add focused source regression contract.
- [x] Update roadmap, phase tracker, Section F kickoff, continuation state and master gap register.
- [ ] Execute PostgreSQL/RLS, API/UI, finance, build and provider acceptance locally.
