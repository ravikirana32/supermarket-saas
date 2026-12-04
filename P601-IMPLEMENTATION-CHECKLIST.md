# P601 Implementation Checklist

- [x] Replace one-step reopen with immutable request.
- [x] Add immutable reviewer decision with one decision per request.
- [x] Enforce tenant RLS and append-only triggers.
- [x] Prevent requester self-approval.
- [x] Require finance permission and recent MFA for review.
- [x] Revalidate manual-review state and prior dispatch-attempt count.
- [x] Reopen only after approval and require provider reconciliation before dispatch.
- [x] Add Store Admin pending review queue and approve/reject actions.
- [x] Add focused source regression contract and rollback migration.
- [x] Update roadmap, tracker, Section F kickoff, continuation state and gap register.
- [ ] Execute migration/rollback, PostgreSQL/RLS, API/build/browser, finance and Razorpay sandbox acceptance locally.
