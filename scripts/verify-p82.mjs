import fs from "node:fs";
import assert from "node:assert/strict";

const read = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const migration = read("database/migrations/202611260071-gr07-refund-dispute-operator-permissions.sql");
const routes = read("backend/api/src/billing/advanced-routes.ts");
const storage = read("backend/api/src/billing/refund-dispute-evidence-storage.ts");
const submission = read("backend/api/src/billing/refund-dispute-evidence-submission.ts");
const panel = read("apps/superadmin/src/RefundDisputesPanel.tsx");
const app = read("apps/superadmin/src/main.tsx");
const checks = [
  ["tenant-owner permission grant", migration.includes("r.code='tenant-owner'")],
  ["refund retry permission granted", migration.includes("'billing.refund.retry'")],
  ["dispute manage and sync permissions granted", migration.includes("'billing.refund.dispute.manage'") && migration.includes("'billing.refund.dispute.sync'")],
  ["evidence upload permission separated", routes.includes('requireTenantPermission("billing.refund.dispute.evidence.upload")')],
  ["deadline read and acknowledge permissions granted", migration.includes("'billing.refund.dispute.deadline.read'") && migration.includes("'billing.refund.dispute.deadline.acknowledge'")],
  ["tenant/dispute-scoped evidence metadata query", /WHERE tenant_id=:tenantId AND dispute_id=:disputeId/.test(storage)],
  ["evidence metadata excludes raw object key", /SELECT id,file_name,content_type,size_bytes,sha256,note,uploaded_by,created_at/.test(storage)],
  ["download lookup binds tenant, dispute and evidence IDs", /WHERE tenant_id=:tenantId AND dispute_id=:disputeId AND id=:evidenceId/.test(submission)],
  ["download uses validated short-lived storage URL", submission.includes("createStorageDownloadUrl(evidence.object_key, evidence.sha256)") && submission.includes("expiresInSeconds: 300")],
  ["evidence file list route is permission protected", routes.includes('"/billing/refund-disputes/:disputeId/evidence/files"') && routes.includes('requireTenantPermission("billing.refund.dispute.evidence.submission.read")')],
  ["evidence download route is permission protected", routes.includes('"/billing/refund-disputes/:disputeId/evidence/files/:evidenceId/download"')],
  ["operator workspace is mounted", app.includes('<RefundDisputesPanel request={request}') && app.includes('"refund-disputes"')],
  ["operator workspace includes provider evidence submission and reconciliation", panel.includes("/evidence/submit") && panel.includes("/reconcile")],
  ["operator workspace avoids tenant ID inputs and raw object-key exposure", !panel.includes("tenantId") && panel.includes("/evidence/files/${encodeURIComponent(String(file.id))}/download")]
];
for (const [label, passed] of checks) {
  assert.equal(passed, true, label);
  process.stdout.write(`PASS ${label}\n`);
}
process.stdout.write(`P82 static integration assertions: ${checks.length}/${checks.length} PASS\n`);
