export const MAX_REFUND_DISPUTE_EVIDENCE_BYTES = 640 * 1024;
export const REFUND_DISPUTE_EVIDENCE_CONTENT_TYPES = ["application/pdf", "image/jpeg", "image/png"] as const;
export const RECONCILABLE_EVIDENCE_SUBMISSION_STATUSES = ["outcome_unknown", "submitting", "provider_processing"] as const;

export function validateRefundDisputeEvidenceFile(input: { size: number; type: string }): string | null {
  if (!Number.isInteger(input.size) || input.size < 1 || input.size > MAX_REFUND_DISPUTE_EVIDENCE_BYTES)
    return "Evidence file must be between 1 byte and 640 KB.";
  if (!(REFUND_DISPUTE_EVIDENCE_CONTENT_TYPES as readonly string[]).includes(input.type))
    return "Only PDF, JPEG and PNG evidence files are supported.";
  return null;
}

export function canReconcileEvidenceSubmission(status: string): boolean {
  return (RECONCILABLE_EVIDENCE_SUBMISSION_STATUSES as readonly string[]).includes(status);
}

export function canSubmitDisputeEvidence(status: string, fileCount: number, note: string): boolean {
  return fileCount > 0 && note.trim().length >= 8 && (status === "open" || status === "evidence_submitted");
}

export function summarizeEvidenceSubmissionEvent(eventType: string): string {
  const summaries: Record<string, string> = {
    submission_started: "Submission started",
    submission_retry_started: "Controlled retry started",
    pre_dispatch_failed: "Evidence preparation failed before dispatch",
    provider_accepted: "Provider accepted evidence",
    failed: "Provider rejected evidence",
    outcome_unknown: "Provider outcome is ambiguous",
    provider_status_accepted: "Provider acceptance confirmed by reconciliation",
    provider_status_rejected: "Provider rejection confirmed by reconciliation",
    provider_status_pending: "Provider is still processing",
    provider_status_not_found: "Provider does not recognize the submission reference",
    reconciliation_started: "Provider status reconciliation started",
    reconciliation_failed: "Provider status reconciliation failed"
  };
  return summaries[eventType] ?? "Evidence submission lifecycle event";
}

export function canRetryEvidenceSubmission(status:string,attemptCount:unknown,nextAttemptAt:unknown,now=Date.now()):boolean{
 if(status!=="failed")return false;
 const attempts=Number(attemptCount);
 if(!Number.isInteger(attempts)||attempts<1||attempts>=10)return false;
 if(nextAttemptAt===null||nextAttemptAt===undefined||nextAttemptAt==="")return true;
 const due=Date.parse(String(nextAttemptAt));
 return Number.isFinite(due)&&due<=now;
}
