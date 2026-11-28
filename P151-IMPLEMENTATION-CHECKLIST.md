# P151 implementation checklist

- [x] Inspect P150 baseline, notification outbox schema, worker, delivery attempts and evidence storage contract.
- [x] Add append-only escalation-to-outbox dispatch ledger and no-recipient outcomes.
- [x] Add idempotent dispatch function with email-first/SMS-fallback contact selection.
- [x] Extend scheduler worker to detect and enqueue overdue notifications.
- [x] Expose outbox/provider status, delivery attempts, current ownership and acknowledgement history in manual repair queue.
- [x] Add current-assignee-only, one-time escalation acknowledgement.
- [x] Add bounded MFA/permission-protected dead-letter recovery for platform SLA notifications.
- [x] Add append-only evidence retention, legal-hold and metadata-integrity lifecycle events.
- [x] Add Superadmin controls and update runbook.
- [x] Update roadmap, tracker, gap register, release preflight and source verifiers.
- [ ] Apply/rollback migration 121 against PostgreSQL and test concurrent dispatch.
- [ ] Verify live email/SMS delivery, provider webhooks and retry/dead-letter recovery.
- [ ] Verify evidence storage retrieval and approved retention/deletion lifecycle.
- [ ] Run live MFA/RBAC API and browser acceptance.
