export type RazorpayWebhookEnvelopeError = "INVALID_EVENT_ID" | "UNSUPPORTED_EVENT";
const SUPPORTED_RAZORPAY_WEBHOOK_EVENTS = new Set([
  "payment.captured",
  "payment.failed",
  "refund.processed",
  "refund.failed",
  "transfer.processed",
  "transfer.failed",
  "transfer.reversed",
]);

/** Validate the deduplication key and event discriminator before touching persistence. */
export function validateRazorpayWebhookEnvelope(eventId: string, eventType: string): "valid" | RazorpayWebhookEnvelopeError {
  if (typeof eventId !== "string" || eventId.length < 1 || eventId.length > 255 ||
      eventId.trim() !== eventId || !/^[A-Za-z0-9._:-]+$/.test(eventId)) {
    return "INVALID_EVENT_ID";
  }
  if (!SUPPORTED_RAZORPAY_WEBHOOK_EVENTS.has(eventType)) return "UNSUPPORTED_EVENT";
  return "valid";
}
