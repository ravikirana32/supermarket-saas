# Notification on-call manual repair runbook

1. Open the GR-07 on-call recovery progress / cycle integrity workspace and identify an open discrepancy case.
2. Create one repair task with a concise summary, actionable remediation plan, priority and due-at timestamp.
3. Assign the task to an operator. Reassignment is recorded in the append-only task event history.
4. The assignee starts work and adds evidence metadata (for example, a log reference, change reference or approved file-storage reference).
5. Submit the task for verification with a meaningful note. Submission is blocked until evidence exists.
6. A different operator independently verifies or rejects the work and records a review note.
7. Review overdue tasks from the queue summary. Active tasks past `dueAt` count as overdue.
8. Close the underlying discrepancy case only after the manual repair is verified and the underlying discrepancy has been independently confirmed resolved. P148 does not automatically close discrepancy cases.

All mutation endpoints require recent MFA and `platform.notifications.delivery.manage`. Queue reads require `platform.notifications.delivery.read`. P150 supports direct PDF/JPEG/PNG evidence upload (maximum 640 KiB). The API validates base64 encoding, file signature and size, computes SHA-256 from the received bytes, uploads through the configured approved evidence-storage gateway, and persists the verified object key, digest, content type, size and verification timestamp. Configure `REFUND_DISPUTE_EVIDENCE_STORAGE_URL` and `REFUND_DISPUTE_EVIDENCE_STORAGE_TOKEN`; uploads fail closed when unavailable. Reference-only evidence remains available, but a client-supplied digest is metadata only and is not marked storage-verified.

Active tasks past `dueAt` can be escalated by the scheduler command `npm --prefix backend/api run notifications:oncall-manual-repair-sla-escalations-worker`, or by the MFA-protected `/sla-escalations/run` endpoint. The database function uses row locking and a unique `(task_id, due_at_snapshot, escalation_type)` key, so repeated or concurrent runs do not duplicate the same overdue escalation. The ledger is an escalation/governance record; it does not prove that email, SMS or a push notification was delivered. Review escalation history in the manual repair queue.

Assignees must be active identity users with the `platform.notifications.delivery.manage` permission. Discrepancy closure now locks the discrepancy row before checking the latest linked repair, serializing closure against task creation. PostgreSQL migration/concurrency tests and live storage gateway acceptance remain release-validation tasks.


## P151 — SLA notification dispatch and evidence lifecycle

- The same scheduler command now detects overdue tasks and calls `identity.run_oncall_manual_repair_sla_notification_dispatch()`. The database creates at most one dispatch record per escalation and one notification outbox row per idempotency key.
- The assigned active operator is notified by email when an email address exists; otherwise SMS is used when a phone number exists. If no active assignee/contact exists, the dispatch is recorded as `no_recipient` for follow-up.
- Run the existing notification outbox worker (`npm run notifications:worker`) with the appropriate email/SMS provider URL and API key configured. The manual repair queue displays dispatch rows, outbox attempts, errors and provider status.
- Interpret statuses carefully: `pending` means queued, `sent` means accepted by the provider, and `provider_delivery_status=delivered` is the provider's delivery confirmation. A queued or sent outbox row is not proof of delivery.
- A dead-letter SLA notification can be requeued through the Superadmin action or `POST /sla-notifications/:outboxId/recover`. Recovery requires recent MFA and `platform.notifications.delivery.recover`, a transient/non-permanent failure, pending provider outcome and remaining recovery budget (maximum three operator requeues). The standard worker handles automatic transient retries before dead-letter.
- Evidence lifecycle events record a retention-until date, legal-hold application/release and metadata-integrity checks. These records are append-only. A metadata check verifies stored metadata consistency only; it does not fetch or re-hash object bytes.
- P151 does not physically delete evidence objects or claim automatic expiry enforcement. Do not delete an object based only on a retention date; object deletion requires an approved storage-provider lifecycle/deletion contract and legal/compliance approval.
- P151 runtime acceptance still requires migration apply/rollback, live email/SMS provider delivery and webhook confirmation, dead-letter recovery, PostgreSQL concurrency and evidence-storage tests.
