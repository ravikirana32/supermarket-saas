export type RefundRetryOperatorAction = "requeue" | "reconcile";
export type RefundRetryActionResult = {
  status?: string;
  providerStatus?: string;
  manualReviewRequired?: boolean;
  financialConfirmationRequired?: boolean;
};

/** Safe operator copy for expected stale-state and recovery errors. */
export function refundRetryActionErrorMessage(code: string): string {
  const messages: Record<string, string> = {
    REFUND_RETRY_DISPATCH_ATTEMPT_LIMIT_REACHED:
      "The dispatch-attempt limit has been reached. Do not requeue this refund; escalate for manual recovery.",
    ONLY_DEFINITIVE_DISPATCH_FAILURE_CAN_BE_REQUEUED:
      "This job is no longer a definitive dispatch failure. Refresh the job and review its latest state before taking action.",
    REFUND_RETRY_INTENT_NOT_PENDING:
      "The linked refund is no longer pending. No retry was queued; review the refund's current financial state.",
    REFUND_INTENT_NOT_PENDING_FOR_PROVIDER_RECONCILIATION:
      "The linked refund is no longer pending. Reconciliation was not applied; review the current refund state.",
    REFUND_INTENT_STATE_CHANGED_DURING_RECONCILIATION:
      "The refund changed while provider reconciliation was running. The provider snapshot was not applied; refresh and review the latest state.",
    REFUND_RETRY_STATE_CHANGED_DURING_RECONCILIATION:
      "The retry job changed while provider reconciliation was running. The provider snapshot was not applied; refresh and review its event history.",
    REFUND_RETRY_JOB_NOT_FOUND:
      "This retry job is no longer available in this tenant. Refresh the list and verify the job reference.",
    REFUND_PROVIDER_RECONCILIATION_UNAVAILABLE:
      "The provider status could not be verified. The outcome remains unknown; do not requeue until reconciliation succeeds or an operator completes manual review.",
    REFUND_PROVIDER_ADAPTER_NOT_CONFIGURED:
      "Provider reconciliation is not configured for this provider. Escalate to the platform administrator; do not resend the refund.",
    REFUND_RETRY_NOTE_REQUIRED:
      "Add an operator note of at least 5 characters before requeueing.",
    REFUND_RETRY_RECONCILIATION_NOTE_REQUIRED:
      "Add an operator note of at least 8 characters before reconciliation."
  };
  return messages[code] ?? `The action could not be completed (${code}). Refresh the retry job and inspect its event history before trying again.`;
}

/** Describes workflow outcomes without implying that provider acceptance is a refund. */
export function refundRetryActionResultMessage(
  action: RefundRetryOperatorAction,
  result: RefundRetryActionResult
): string {
  if (result.manualReviewRequired) {
    return "Provider-reference evidence conflicts. The job remains outcome unknown and requires manual review; no financial refund was confirmed or posted.";
  }
  if (action === "requeue") {
    return "Retry job requeued for normal worker processing. This does not send a provider request immediately or confirm a financial refund.";
  }
  switch (result.status) {
    case "submitted":
      return "Provider reports acceptance. The refund remains subject to its authenticated confirmation workflow; no financial refund was confirmed by this lookup.";
    case "dispatch_failed":
      return "Provider reports a definitive rejection. Review the job and event history before considering another attempt.";
    case "outcome_unknown":
      return "Provider still reports a processing or unconfirmed outcome. Do not requeue; the job requires a later reconciliation or manual review.";
    default:
      return `Provider reconciliation recorded${result.providerStatus ? ` (${result.providerStatus})` : ""}. Financial refund confirmation remains separate.`;
  }
}
