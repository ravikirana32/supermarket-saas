# P151 — GR-07 SLA Escalation Delivery and Evidence Lifecycle

## Baseline
- P150 cumulative release.
- Scope: deliver overdue repair notifications through the existing notification outbox, expose delivery/retry state, and add evidence retention/legal-hold/metadata-integrity governance.

## Delivered
1. Migration `202611270121-gr07-manual-repair-sla-delivery-evidence-lifecycle.sql` adds an append-only dispatch mapping from each escalation to one notification outbox item, with durable no-recipient outcomes.
2. `identity.run_oncall_manual_repair_sla_notification_dispatch()` idempotently selects the active assignee and uses email first, otherwise SMS. Missing/inactive assignees or missing contact methods create `no_recipient` records; tasks that have already become terminal are recorded as `suppressed`.
3. The P150 scheduler worker now runs overdue detection followed by outbox enqueue. It does not itself send provider messages; the existing `notifications:worker` handles provider delivery and retries.
4. Queue API and Superadmin expose dispatch rows, outbox status, attempts, errors, provider delivery status, current task ownership and acknowledgement history.
5. The current active task assignee can acknowledge an escalation exactly once; the append-only acknowledgement ledger records the operator and note. Ownership remains governed by the existing task assignment/reassignment lifecycle.
6. A dedicated dead-letter recovery endpoint supports platform-level (tenant_id NULL) SLA notification recovery with recent MFA, `platform.notifications.delivery.recover`, transient failure gating and a maximum of three operator requeues.
7. Evidence lifecycle events support retention-until metadata, legal-hold apply/release, and metadata-integrity check history. Events are append-only.
8. Metadata-integrity checks validate persisted object key, content type, size, digest and upload receipt timestamp. They do not retrieve or re-hash object bytes.
9. Updated Superadmin controls, runbook, roadmap, tracker, gap register and release preflight.

## Delivery semantics
- `pending` = queued for worker.
- `sent` = accepted by provider; not necessarily delivered to recipient.
- `provider_delivery_status=delivered` = provider-reported delivery.
- `dead_letter` = automatic retries exhausted or terminal failure.
- `no_recipient` = no active assignee/contact was available at enqueue time.
- `suppressed` = the repair task became terminal before notification dispatch.
- Provider webhook configuration is required for confirmed delivery outcomes.

## Evidence lifecycle limits
- Retention dates and legal holds are append-only governance records.
- No evidence object is physically deleted by P151.
- Storage-provider object re-fetch, byte-level re-hash, lifecycle deletion and legal/compliance retention policy remain external acceptance/design gates. Do not equate metadata validation with binary integrity verification.

## Runtime validation pending
- PostgreSQL migration 121 apply/rollback and concurrent idempotency tests.
- Email/SMS worker delivery, provider webhook status, transient retry and dead-letter recovery.
- Live MFA/RBAC and Superadmin browser acceptance.
- Evidence storage retrieval and approved retention/deletion lifecycle.

