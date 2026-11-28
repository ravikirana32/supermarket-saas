# P118 Implementation Checklist — GR-07 On-call Capacity Selection

- [x] Normalize workload and capacity before eligibility and ranking.
- [x] Use normalized values for utilization-ratio ordering.
- [x] Exclude blank operator identifiers.
- [x] Preserve deterministic primary/backup and user-ID tie-breaks.
- [x] Add edge-case contract probe.
- [x] Add source integration verifier.
- [x] Add package scripts.
- [ ] PostgreSQL concurrency and capacity-boundary acceptance.
- [ ] Full API/Superadmin build and operator browser E2E.
