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
export type PaymentFailureAssessment =
  | { status: "recorded" | "duplicate" }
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
  return { status: "recorded" };
}
