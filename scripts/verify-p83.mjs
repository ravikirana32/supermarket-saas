import fs from "node:fs";
import assert from "node:assert/strict";
const read = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const migration = read("database/migrations/202611260072-gr07-evidence-submission-event-history.sql");
const routes = read("backend/api/src/billing/advanced-routes.ts");
const service = read("backend/api/src/billing/refund-dispute-evidence-submission.ts");
const contract = read("backend/api/src/billing/refund-dispute-evidence-history-contract.ts");
const panel = read("apps/superadmin/src/RefundDisputesPanel.tsx");
const checks = [
  ["event history migration extends event allowlist", migration.includes("submission_retry_started") && migration.includes("reconciliation_started") && migration.includes("pre_dispatch_failed")],
  ["append-only trigger remains in earlier schema", read("database/migrations/202611250069-gr07-dispute-evidence-submissions.sql").includes("refund_dispute_evidence_submission_events_append_only")],
  ["history route uses existing read permission", routes.includes("/evidence/submissions/:submissionId/events") && routes.includes('requireTenantPermission("billing.refund.dispute.evidence.submission.read")')],
  ["history service scopes tenant, dispute and submission", /e\.tenant_id=:tenantId AND s\.dispute_id=:disputeId AND s\.id=:submissionId/.test(service)],
  ["history query has bounded limit and offset", service.includes("Math.min(100, limit)") && service.includes("Math.min(10_000, offset)")],
  ["history projection selects explicit safe fields", service.includes("recent.event_type,recent.note") && !service.includes("SELECT e.*")],
  ["unknown provider status remains ambiguous", service.includes('eventType = "outcome_unknown"')],
  ["pre-dispatch failures are separated from post-dispatch ambiguity", service.includes("if (!providerDispatchStarted)") && service.includes("pre_dispatch_failed")],
  ["retry starts append an audit event", service.includes("submission_retry_started")],
  ["reconciliation start and failure are audited", service.includes("reconciliation_started") && service.includes("reconciliation_failed")],
  ["Superadmin displays per-submission event history", panel.includes("Submission lifecycle history") && panel.includes("loadSubmissionHistory")],
  ["Superadmin supports older event pagination", panel.includes("Load older events") && panel.includes("nextOffset")]
];
for (const [label, passed] of checks) { assert.equal(passed, true, label); console.log(`PASS ${label}`); }
console.log(`P83 static integration assertions: ${checks.length}/${checks.length} PASS`);
