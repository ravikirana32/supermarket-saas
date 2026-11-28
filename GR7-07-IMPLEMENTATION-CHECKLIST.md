# GR7-07 Implementation Checklist

- [x] Add explicit blind-close option to cash shift close API.
- [x] Require denomination breakdown for blind close.
- [x] Verify denomination total equals independently submitted cash count.
- [x] Require denomination entries to be owned by the shift cashier.
- [x] Persist immutable closure evidence in the same transaction as shift closure.
- [x] Expose closure evidence in shift report.
- [x] Add contract tests for denomination reconciliation and evidence identity.
- [x] Correct over-escaped minor-unit validators for denomination, handover and bank deposit operations.
- [x] Add ordered tenant-RLS migration.
- [ ] Execute semantic TypeScript typecheck and Vitest with installed dependencies.
- [ ] Execute migration against PostgreSQL and verify tenant RLS/append-only triggers.
- [ ] Run cashier/supervisor close-shift E2E.
