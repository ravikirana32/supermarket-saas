export type LateCaptureDispatchOutcome = "accepted" | "rejected" | "unknown";
export type LateCaptureDispatchState = "submitted" | "rejected" | "outcome_unknown";

export function lateCaptureRefundIdempotencyKey(obligationId: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(obligationId))
    throw new Error("INVALID_LATE_CAPTURE_OBLIGATION_ID");
  return `late-capture-refund:${obligationId.toLowerCase()}`;
}

/** Provider 2xx means accepted for processing, never refund confirmation. */
export function lateCaptureDispatchState(outcome: LateCaptureDispatchOutcome): LateCaptureDispatchState {
  if (outcome === "accepted") return "submitted";
  if (outcome === "rejected") return "rejected";
  return "outcome_unknown";
}

export function canDispatchLateCaptureRefund(input: {
  obligationStatus: string; dispatchStatus: string; attempts: number; providerConfigured: boolean;
}): boolean {
  return input.obligationStatus === "refund_due" && input.dispatchStatus === "pending" &&
    input.attempts < 1 && input.providerConfigured;
}
