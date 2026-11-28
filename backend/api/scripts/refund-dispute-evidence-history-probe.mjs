import assert from "node:assert/strict";
import {
  REFUND_DISPUTE_EVIDENCE_SUBMISSION_EVENT_TYPES,
  projectRefundDisputeEvidenceSubmissionEvent,
  summarizeRefundDisputeEvidenceSubmissionEvent
} from "../src/billing/refund-dispute-evidence-history-contract.ts";

assert.equal(REFUND_DISPUTE_EVIDENCE_SUBMISSION_EVENT_TYPES.length, 12);
assert.equal(new Set(REFUND_DISPUTE_EVIDENCE_SUBMISSION_EVENT_TYPES).size, 12);
for (const eventType of REFUND_DISPUTE_EVIDENCE_SUBMISSION_EVENT_TYPES) {
  assert.ok(summarizeRefundDisputeEvidenceSubmissionEvent(eventType).length > 10);
}
assert.match(summarizeRefundDisputeEvidenceSubmissionEvent("outcome_unknown"), /ambiguous/);
assert.match(summarizeRefundDisputeEvidenceSubmissionEvent("reconciliation_started"), /read-only/);
assert.match(summarizeRefundDisputeEvidenceSubmissionEvent("provider_accepted"), /explicitly accepted/);
assert.match(summarizeRefundDisputeEvidenceSubmissionEvent("unknown_future_event"), /lifecycle event/);

const projected = projectRefundDisputeEvidenceSubmissionEvent({
  id: "event-1", event_type: "provider_status_pending", note: "operator note",
  provider_submission_id: "provider-sub-1", occurred_at: new Date("2026-11-26T00:00:00.000Z"),
  raw_payload: { secret: "must-not-leak" }, provider_token: "must-not-leak"
});
assert.deepEqual(projected, {
  id: "event-1", eventType: "provider_status_pending",
  summary: "Provider reports that evidence is still processing",
  note: "operator note", providerSubmissionId: "provider-sub-1",
  occurredAt: "2026-11-26T00:00:00.000Z"
});
assert.equal(JSON.stringify(projected).includes("must-not-leak"), false);
assert.equal(projectRefundDisputeEvidenceSubmissionEvent({ event_type: "forged", note: "x" }).eventType, "unknown");
assert.equal(projectRefundDisputeEvidenceSubmissionEvent({ event_type: "failed", note: "x".repeat(700) }).note.length, 500);
console.log("Refund dispute evidence history contract: 20 assertions passed");
