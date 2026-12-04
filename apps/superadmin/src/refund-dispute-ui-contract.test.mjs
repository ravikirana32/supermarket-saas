import test from "node:test";
import assert from "node:assert/strict";
import { validateRefundDisputeEvidenceFile, canReconcileEvidenceSubmission, canSubmitDisputeEvidence, canRetryEvidenceSubmission } from "./refund-dispute-ui-contract.ts";

test("evidence upload accepts only bounded PDF/JPEG/PNG files", () => {
  assert.equal(validateRefundDisputeEvidenceFile({ size: 1, type: "application/pdf" }), null);
  assert.equal(validateRefundDisputeEvidenceFile({ size: 640 * 1024, type: "image/png" }), null);
  assert.match(validateRefundDisputeEvidenceFile({ size: 0, type: "application/pdf" }), /between 1 byte/);
  assert.match(validateRefundDisputeEvidenceFile({ size: 640 * 1024 + 1, type: "image/jpeg" }), /between 1 byte/);
  assert.match(validateRefundDisputeEvidenceFile({ size: 100, type: "text/html" }), /Only PDF/);
});

test("only ambiguous or processing evidence submissions can be reconciled", () => {
  for (const status of ["outcome_unknown", "submitting", "provider_processing"]) assert.equal(canReconcileEvidenceSubmission(status), true);
  for (const status of ["submitted", "failed", "cancelled", "unknown"]) assert.equal(canReconcileEvidenceSubmission(status), false);
});

test("evidence submission requires files, a sufficient note and an accepting dispute state", () => {
  assert.equal(canSubmitDisputeEvidence("open", 1, "Submit evidence"), true);
  assert.equal(canSubmitDisputeEvidence("evidence_submitted", 2, "Submit additional evidence"), true);
  assert.equal(canSubmitDisputeEvidence("closed", 1, "Submit evidence"), false);
  assert.equal(canSubmitDisputeEvidence("open", 0, "Submit evidence"), false);
  assert.equal(canSubmitDisputeEvidence("open", 1, "short"), false);
});

test("evidence submission history renders safe lifecycle summaries for known and future events", async () => {
  const { summarizeEvidenceSubmissionEvent } = await import("./refund-dispute-ui-contract.ts");
  assert.equal(summarizeEvidenceSubmissionEvent("submission_retry_started"), "Controlled retry started");
  assert.match(summarizeEvidenceSubmissionEvent("outcome_unknown"), /ambiguous/);
  assert.match(summarizeEvidenceSubmissionEvent("reconciliation_started"), /reconciliation started/);
  assert.equal(summarizeEvidenceSubmissionEvent("future_provider_event"), "Evidence submission lifecycle event");
});

test("failed evidence submission retry is enabled only after backoff and below the attempt limit",()=>{const now=Date.parse("2026-12-04T12:00:00Z");assert.equal(canRetryEvidenceSubmission("failed",2,"2026-12-04T11:59:00Z",now),true);assert.equal(canRetryEvidenceSubmission("failed",2,"2026-12-04T12:01:00Z",now),false);assert.equal(canRetryEvidenceSubmission("failed",10,null,now),false);assert.equal(canRetryEvidenceSubmission("dead_lettered",3,null,now),false);assert.equal(canRetryEvidenceSubmission("outcome_unknown",1,null,now),false);});
