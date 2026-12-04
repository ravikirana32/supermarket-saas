# P515 Implementation Checklist

- [x] Add BigInt cumulative line-value allocation helper.
- [x] Calculate default return refund from approved per-line quantities and original line totals.
- [x] Preserve exact cumulative rounding across multiple partial returns.
- [x] Block concurrent open return requests for the same order line.
- [x] Cap supervisor override at calculated return value.
- [x] Display expected/approved return amount in Superadmin.
- [x] Add unit/source contracts and update roadmap/gap register.
- [ ] Execute Vitest, Node contract, API/PostgreSQL/build/browser and finance acceptance.
- [ ] Continue POD and end-to-end return lifecycle integration.
