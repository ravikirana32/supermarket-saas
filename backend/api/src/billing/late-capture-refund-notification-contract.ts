export type LateCaptureRefundNotificationStatus = "retry_queued" | "confirmed" | "failed";

export function lateCaptureRefundNotificationKey(obligationId: string, status: LateCaptureRefundNotificationStatus, attempt: number): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(obligationId))
    throw new Error("INVALID_LATE_CAPTURE_REFUND_OBLIGATION_ID");
  if (!Number.isInteger(attempt) || attempt < 1 || attempt > 10) throw new Error("INVALID_LATE_CAPTURE_REFUND_ATTEMPT");
  if (!["retry_queued", "confirmed", "failed"].includes(status)) throw new Error("INVALID_LATE_CAPTURE_REFUND_NOTIFICATION_STATUS");
  return `late-capture-refund-status:${obligationId}:${status}:${attempt}`;
}

export function lateCaptureRefundCustomerGuidance(status: LateCaptureRefundNotificationStatus): string {
  switch (status) {
    case "retry_queued": return "Your refund is being processed again. No further action is needed.";
    case "confirmed": return "Your refund has been confirmed by the payment provider.";
    case "failed": return "Your refund could not be completed. The merchant is reviewing the next recovery step.";
  }
}
