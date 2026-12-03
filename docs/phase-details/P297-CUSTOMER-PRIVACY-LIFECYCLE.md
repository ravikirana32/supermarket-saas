# P297 — Customer Privacy Lifecycle and Retention

## Source implementation
- Expanded customer data exports to include profile, addresses, verified notification contacts, preferences, consent history, orders, order lines, refunds, cancellation history, dispute history, loyalty/referral history and privacy request history.
- Export requests now transition to completed and store a SHA-256 fingerprint and data summary after the export is prepared for the authenticated customer.
- Added a tenant-owner deletion review workflow with approve/reject decisions, append-only request events and explicit outcomes.
- Added legal, financial, dispute and operational holds. Deletion is blocked by active holds, active orders or unsettled refunds; operational/financial blockers create a hold that must be resolved and released before approval can be retried.
- Approved deletion pseudonymizes the tenant customer profile, removes saved addresses/preferences/push devices/verified notification contacts and verification challenges, redacts order address snapshots/customer notes and notification destinations/payloads, deactivates referral codes and rejects pending referrals. Open disputes block deletion and create a dispute hold.
- Completed order, tax, payment, refund, consent and financial ledger history is retained for statutory/accounting traceability. The global identity account is retained because it may be shared across tenants or other roles.
- Added tenant-configurable notification payload/destination retention, append-only privacy audit events, a retention-run ledger and a scheduled retention worker.
- Added Store Admin privacy request, hold and retention-policy workspace.
- Marketplace parent refund confirmation now also invokes the referral reward clawback for each confirmed child-order refund.

## Deferred acceptance
Migration/rollback, TypeScript/typecheck/build, automated tests, PostgreSQL/RLS/locking/concurrency, worker scheduling, browser/mobile and operational acceptance remain deferred to the user's local validation window. Legal policy sign-off remains an external governance gate.
