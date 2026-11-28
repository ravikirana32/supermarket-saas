# GR3-01 Implementation Checklist

- [x] Add tax treatment and reverse-charge metadata.
- [x] Add effective-dated state-specific rate version governance.
- [x] Reject overlapping active tax-rate date ranges under transaction advisory lock.
- [x] Enforce CGST/SGST parity and prohibit mixing IGST with intrastate components.
- [x] Protect tax rate version fields from mutation.
- [x] Add tax code list/update/activate/deactivate/archive APIs.
- [x] Add tax rate list/deactivate APIs.
- [x] Add transactional tax configuration audit events.
- [x] Prevent taxable quote fallback when active effective tax rate is absent.
- [x] Add source contract tests.
- [x] Update gap register, history, roadmap and phase tracker.
- [ ] PostgreSQL migration execution (deferred for local validation).
- [ ] Semantic TypeScript build and Vitest execution (deferred for local validation).
- [ ] Finance-approved GST test-vector execution (deferred for local validation).
- [ ] Browser/POS/mobile E2E (deferred for local validation).
