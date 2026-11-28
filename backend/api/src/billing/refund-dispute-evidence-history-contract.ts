export const REFUND_DISPUTE_EVIDENCE_SUBMISSION_EVENT_TYPES = [
  "submission_started", "submission_retry_started", "pre_dispatch_failed",
  "provider_accepted", "failed", "outcome_unknown", "provider_status_accepted",
  "provider_status_rejected", "provider_status_pending", "provider_status_not_found",
  "reconciliation_started", "reconciliation_failed"
] as const;

export type RefundDisputeEvidenceSubmissionEventType = typeof REFUND_DISPUTE_EVIDENCE_SUBMISSION_EVENT_TYPES[number];

const SUMMARIES: Record<RefundDisputeEvidenceSubmissionEventType, string> = {
  submission_started: "Evidence submission created and queued for provider dispatch",
  submission_retry_started: "Controlled retry started after a definitive failure",
  pre_dispatch_failed: "Evidence preparation failed before provider dispatch; retry may be possible",
  provider_accepted: "Provider explicitly accepted the evidence submission",
  failed: "Provider definitively rejected the evidence submission",
  outcome_unknown: "Provider dispatch outcome is ambiguous; reconciliation is required",
  provider_status_accepted: "Provider reconciliation confirmed evidence acceptance",
  provider_status_rejected: "Provider reconciliation confirmed evidence rejection",
  provider_status_pending: "Provider reports that evidence is still processing",
  provider_status_not_found: "Provider did not recognize the submission reference; outcome remains unresolved",
  reconciliation_started: "Operator initiated a read-only provider status reconciliation",
  reconciliation_failed: "Provider status lookup failed; persisted submission state was not changed"
};

export function summarizeRefundDisputeEvidenceSubmissionEvent(value: unknown): string {
  return typeof value === "string" && Object.hasOwn(SUMMARIES, value)
    ? SUMMARIES[value as RefundDisputeEvidenceSubmissionEventType]
    : "Evidence submission lifecycle event";
}

export function projectRefundDisputeEvidenceSubmissionEvent(row: Record<string, unknown>) {
  const eventType = typeof row.event_type === "string" && Object.hasOwn(SUMMARIES, row.event_type)
    ? row.event_type as RefundDisputeEvidenceSubmissionEventType : "unknown";
  const note = typeof row.note === "string" ? row.note.slice(0, 500) : "";
  const providerSubmissionId = typeof row.provider_submission_id === "string"
    ? row.provider_submission_id.slice(0, 180) : null;
  const occurredAt = row.occurred_at instanceof Date ? row.occurred_at.toISOString()
    : typeof row.occurred_at === "string" ? row.occurred_at : null;
  return {
    id: typeof row.id === "string" ? row.id : "",
    eventType,
    summary: summarizeRefundDisputeEvidenceSubmissionEvent(eventType),
    note,
    providerSubmissionId,
    occurredAt
  };
}
