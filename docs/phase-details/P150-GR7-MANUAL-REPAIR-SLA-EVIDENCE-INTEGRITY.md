# P150 — GR-07 Manual Repair SLA and Evidence Integrity Hardening

## Baseline and intent
- Baseline: P149 cumulative release.
- Scope: durable overdue escalation, operator eligibility, server-computed evidence integrity, approved object-storage integration, escalation history, and discrepancy closure serialization.
- No gap is promoted to RESOLVED solely because source code or static probes pass.

## Delivered
1. Migration `202611270120-gr07-manual-repair-sla-evidence-integrity.sql` adds append-only SLA escalation history and verified evidence object metadata.
2. `identity.run_oncall_manual_repair_sla_escalations()` detects overdue active tasks using `FOR UPDATE SKIP LOCKED`; uniqueness by task, due-date snapshot and escalation type makes repeated/concurrent runs idempotent.
3. API scheduler invocation endpoint and a standalone scheduler worker are provided. The resulting ledger is an escalation governance record only; it does not claim message delivery.
4. Assignment validates that the target identity user is active and has `platform.notifications.delivery.manage`.
5. Evidence upload supports PDF/JPEG/PNG up to 640 KiB, strict base64 and signature checks, server-side SHA-256, HTTPS storage gateway calls, and strict validation of returned object key/digest/size.
6. Evidence rows persist the object key, content type, byte count, server-computed digest and storage verification timestamp. Reference-only evidence remains possible and is not represented as verified binary storage.
7. Queue API includes escalation history. Discrepancy closure locks the case row before checking repair verification, serializing it with repair creation which already locks the same case row.

## Validation boundary
- Source contract and integration probes are intended to run with Node.
- Static migration checks do not execute SQL.
- Not claimed without live infrastructure: PostgreSQL migration apply/rollback, concurrent scheduler runs, RLS/permission integration, storage gateway upload/retrieval/deletion, API MFA/RBAC, and browser UI acceptance.
- Existing P145–P149 regression verifiers are retained and should be run as a cumulative source regression suite.

## Operational configuration
- Evidence storage reuses `REFUND_DISPUTE_EVIDENCE_STORAGE_URL` and `REFUND_DISPUTE_EVIDENCE_STORAGE_TOKEN`.
- Scheduler command: `npm --prefix backend/api run notifications:oncall-manual-repair-sla-escalations-worker`.
- The scheduler may run repeatedly; database idempotency prevents duplicate records for the same task/due-date/escalation-type snapshot.
- API endpoint: `POST /platform/notifications/on-call-recovery-progress-cycle-integrity/manual-repairs/sla-escalations/run` (recent MFA + `platform.notifications.delivery.manage`).
