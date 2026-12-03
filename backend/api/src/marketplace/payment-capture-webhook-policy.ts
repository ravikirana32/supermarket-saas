export type PaymentCaptureAssessment =
  | { status: "accept" | "duplicate" }
  | { status: "attention_required"; reason: "CAPTURE_AFTER_FAILED_ATTEMPT" | "ANOTHER_ATTEMPT_ALREADY_CAPTURED" | "PAYMENT_ID_CONFLICT" }
  | { status: "invalid"; reason: "PAYMENT_ID_INVALID" };

/** Prevent a late/duplicate capture from being attached to an unrelated marketplace attempt. */
export function assessPaymentCapture(input: {
  attemptStatus: string;
  storedPaymentId: string | null;
  incomingPaymentId: unknown;
  anotherAttemptCaptured: boolean;
}): PaymentCaptureAssessment {
  if (typeof input.incomingPaymentId !== "string" || !/^pay_[A-Za-z0-9]+$/.test(input.incomingPaymentId)) {
    return { status: "invalid", reason: "PAYMENT_ID_INVALID" };
  }
  if (input.storedPaymentId && input.storedPaymentId !== input.incomingPaymentId) {
    return { status: "attention_required", reason: "PAYMENT_ID_CONFLICT" };
  }
  if (input.attemptStatus === "captured") return { status: "duplicate" };
  if (input.attemptStatus === "failed") return { status: "attention_required", reason: "CAPTURE_AFTER_FAILED_ATTEMPT" };
  if (input.anotherAttemptCaptured) return { status: "attention_required", reason: "ANOTHER_ATTEMPT_ALREADY_CAPTURED" };
  return { status: "accept" };
}
export type PaymentAttemptReuseDecision = "create_new" | "replay" | "reconcile" | "idempotency_conflict" | "failed_attempt_replay";

/** Decide whether a parent checkout request may replay, reconcile or start a fresh attempt. */
export function assessPaymentAttemptReuse(
  latest: { idempotencyKey: string; providerOrderId: string | null; status: string } | null,
  requestedIdempotencyKey: string,
): PaymentAttemptReuseDecision {
  if (!latest) return "create_new";
  if (latest.status === "failed") {
    return latest.idempotencyKey === requestedIdempotencyKey ? "failed_attempt_replay" : "create_new";
  }
  if (latest.idempotencyKey !== requestedIdempotencyKey) return "idempotency_conflict";
  if (latest.status === "created" && latest.providerOrderId) return "replay";
  if (["creating", "outcome_unknown", "captured"].includes(latest.status)) return "reconcile";
  return "idempotency_conflict";
}
export type PaymentFailureAssessment =
  | { status: "failed" | "duplicate" }
  | { status: "conflict"; reason: "PAYMENT_FAILURE_AFTER_CAPTURE" | "PAYMENT_FAILURE_ID_CONFLICT" }
  | { status: "invalid"; reason: "PAYMENT_ID_INVALID" | "PAYMENT_FAILURE_STATUS_INVALID" };

/** Persist only a genuine failed payment for its exact marketplace attempt. */
export function assessPaymentFailure(input: {
  attemptStatus: string;
  storedPaymentId: string | null;
  incomingPaymentId: unknown;
  providerStatus: unknown;
}): PaymentFailureAssessment {
  if (input.providerStatus !== "failed") return { status: "invalid", reason: "PAYMENT_FAILURE_STATUS_INVALID" };
  if (typeof input.incomingPaymentId !== "string" || !/^pay_[A-Za-z0-9]+$/.test(input.incomingPaymentId)) {
    return { status: "invalid", reason: "PAYMENT_ID_INVALID" };
  }
  if (input.storedPaymentId && input.storedPaymentId !== input.incomingPaymentId) {
    return { status: "conflict", reason: "PAYMENT_FAILURE_ID_CONFLICT" };
  }
  if (input.attemptStatus === "captured") return { status: "conflict", reason: "PAYMENT_FAILURE_AFTER_CAPTURE" };
  if (input.attemptStatus === "failed") return input.storedPaymentId === input.incomingPaymentId
    ? { status: "duplicate" }
    : { status: "conflict", reason: "PAYMENT_FAILURE_ID_CONFLICT" };
  return { status: "failed" };
}
