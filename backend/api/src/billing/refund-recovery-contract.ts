export const MAX_REFUND_RETRY_ATTEMPTS = 5;
export const MAX_REFUND_RETRY_DELAY_MINUTES = 24 * 60;

export function refundRetryDelayMinutes(attempt: number): number {
  if (!Number.isInteger(attempt) || attempt < 1 || attempt > MAX_REFUND_RETRY_ATTEMPTS) {
    throw new Error("REFUND_RETRY_ATTEMPT_OUT_OF_RANGE");
  }
  return Math.min(15 * (2 ** (attempt - 1)), MAX_REFUND_RETRY_DELAY_MINUTES);
}

export type RefundDisputeStatus = "open" | "evidence_submitted" | "won" | "lost" | "closed";
const disputeTransitions: Record<RefundDisputeStatus, RefundDisputeStatus[]> = {
  open: ["evidence_submitted", "won", "lost", "closed"],
  evidence_submitted: ["won", "lost", "closed"],
  won: ["closed"],
  lost: ["closed"],
  closed: []
};

export function canTransitionRefundDispute(from: RefundDisputeStatus, to: RefundDisputeStatus): boolean {
  return disputeTransitions[from]?.includes(to) ?? false;
}


export type RefundRetryProviderCallbackOutcome = "confirmed" | "failed";
export type RefundRetryJobStatus = "scheduled" | "ready" | "dispatching" | "submitted" | "dispatch_failed" | "outcome_unknown" | "cancelled";

/** Maps an authoritative refund callback onto its dispatch job without reopening cancelled work. */
export function refundRetryStatusAfterProviderCallback(
  current: RefundRetryJobStatus, outcome: RefundRetryProviderCallbackOutcome
): RefundRetryJobStatus | null {
  if (current === "cancelled") return null;
  return outcome === "confirmed" ? "submitted" : "dispatch_failed";
}


/** A retry can be requeued only while its child refund intent is still pending. */
export function canRequeueRefundRetryJob(jobStatus: RefundRetryJobStatus, refundStatus: string): boolean {
  return jobStatus === "dispatch_failed" && refundStatus === "pending";
}


/** Conflicting non-empty provider references are evidence conflicts, never last-write-wins. */
export function hasRefundProviderReferenceConflict(existing: string | null | undefined,
  incoming: string | null | undefined): boolean {
  return Boolean(existing && incoming && existing !== incoming);
}


/** Final worker gate: a provider call is permitted only for a live claimed job and pending child intent. */
export function canDispatchClaimedRefundRetry(jobStatus: RefundRetryJobStatus, refundStatus: string, leaseValid: boolean): boolean {
  return jobStatus === "dispatching" && refundStatus === "pending" && leaseValid;
}


export type RefundProviderReconciliationStatus = "accepted" | "rejected" | "processing" | "not_found";

/** Maps a read-only provider lookup to retry workflow state, never to financial confirmation. */
export function refundRetryStatusAfterProviderReconciliation(
  providerStatus: RefundProviderReconciliationStatus
): RefundRetryJobStatus {
  if (providerStatus === "accepted") return "submitted";
  if (providerStatus === "rejected") return "dispatch_failed";
  // A processing or not-found response is not proof that dispatch was rejected.
  return "outcome_unknown";
}

/** A provider snapshot is applicable only while both records retain their expected states. */
export function canApplyRefundRetryReconciliation(
  jobStatus: RefundRetryJobStatus, refundIntentStatus: string
): boolean {
  return jobStatus === "outcome_unknown" && refundIntentStatus === "pending";
}


/** A retry dispatch counter is a hard safety ceiling, not merely a database bound. */
export const MAX_REFUND_PROVIDER_DISPATCH_ATTEMPTS = 10;
export function canClaimRefundRetryDispatch(status: RefundRetryJobStatus, attempts: number): boolean {
  return status === "ready" && Number.isInteger(attempts) && attempts >= 0 && attempts < MAX_REFUND_PROVIDER_DISPATCH_ATTEMPTS;
}


export type RefundRetryRecoveryAction =
  | "wait_for_schedule"
  | "monitor_dispatch"
  | "reconcile_provider_outcome"
  | "review_dispatch_failure"
  | "manual_recovery_required"
  | "no_action";

/** Operator-facing recovery guidance is informational and never mutates refund state. */
export function refundRetryOperatorRecoveryState(
  jobStatus: RefundRetryJobStatus, dispatchAttempts: number, refundIntentStatus: string
): { dispatchAttempts: number; maxDispatchAttempts: number; remainingDispatchAttempts: number; exhausted: boolean; recoveryAction: RefundRetryRecoveryAction } {
  const validAttempts = Number.isInteger(dispatchAttempts) && dispatchAttempts >= 0 ? dispatchAttempts : 0;
  const exhausted = validAttempts >= MAX_REFUND_PROVIDER_DISPATCH_ATTEMPTS;
  let recoveryAction: RefundRetryRecoveryAction;
  if (refundIntentStatus !== "pending" || jobStatus === "submitted") recoveryAction = "no_action";
  else if (exhausted) recoveryAction = "manual_recovery_required";
  else if (jobStatus === "cancelled") recoveryAction = "no_action";
  else if (jobStatus === "outcome_unknown") recoveryAction = "reconcile_provider_outcome";
  else if (jobStatus === "dispatch_failed") recoveryAction = "review_dispatch_failure";
  else if (jobStatus === "scheduled") recoveryAction = "wait_for_schedule";
  else if (jobStatus === "ready" || jobStatus === "dispatching") recoveryAction = "monitor_dispatch";
  else recoveryAction = "no_action";
  return { dispatchAttempts: validAttempts, maxDispatchAttempts: MAX_REFUND_PROVIDER_DISPATCH_ATTEMPTS,
    remainingDispatchAttempts: Math.max(0, MAX_REFUND_PROVIDER_DISPATCH_ATTEMPTS - validAttempts), exhausted, recoveryAction };
}


export type RefundRetryDispatchEventView = {
  eventType: string;
  summary: string;
  category: "dispatch" | "provider" | "operator" | "reconciliation" | "safety" | "system";
};

/** Safe operator-facing event projection; never exposes raw provider error text or payloads. */
export function refundRetryDispatchEventView(eventType: string): RefundRetryDispatchEventView {
  const known: Record<string, Omit<RefundRetryDispatchEventView, "eventType">> = {
    dispatch_started: { category: "dispatch", summary: "A provider dispatch attempt was started." },
    dispatch_claimed: { category: "dispatch", summary: "A provider dispatch attempt was claimed." },
    dispatch_suppressed_stale: { category: "safety", summary: "Dispatch was suppressed because the claim or refund state was no longer current." },
    dispatch_cancelled_terminal: { category: "safety", summary: "Dispatch was cancelled because the refund intent was already terminal." },
    retry_cancelled_non_pending_intent: { category: "safety", summary: "Retry was cancelled because the child refund intent was no longer pending." },
    dispatch_result_superseded: { category: "safety", summary: "A late dispatch result was recorded but not applied to the retry state." },
    dispatch_attempt_limit_reached: { category: "safety", summary: "Dispatch was stopped because the maximum attempt count was reached." },
    submitted: { category: "provider", summary: "The provider accepted the dispatch request; financial confirmation remains separate." },
    dispatch_failed: { category: "provider", summary: "The provider dispatch returned a definitive failure." },
    callback_confirmed: { category: "provider", summary: "An authenticated provider callback confirmed the refund; financial posting is handled by the refund confirmation workflow." },
    callback_failed: { category: "provider", summary: "An authenticated provider callback reported refund failure." },
    outcome_unknown: { category: "provider", summary: "The dispatch outcome is unknown and requires reconciliation." },
    provider_reference_conflict: { category: "safety", summary: "Provider-reference evidence conflicts; manual review is required." },
    operator_requeued: { category: "operator", summary: "An operator requeued the retry job." },
    reconciliation_unavailable: { category: "reconciliation", summary: "Provider status reconciliation could not be completed." },
    provider_status_accepted: { category: "reconciliation", summary: "Provider status lookup reported acceptance; financial confirmation is still separate." },
    provider_status_rejected: { category: "reconciliation", summary: "Provider status lookup reported rejection." },
    provider_status_processing: { category: "reconciliation", summary: "Provider status lookup reported that processing is ongoing." },
    provider_status_not_found: { category: "reconciliation", summary: "Provider status lookup found no matching request; outcome remains unconfirmed." }
  };
  return { eventType, ...(known[eventType] ?? { category: "system" as const, summary: "A refund retry lifecycle event was recorded." }) };
}
