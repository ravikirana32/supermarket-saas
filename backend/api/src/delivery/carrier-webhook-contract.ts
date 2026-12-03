export type CarrierWebhookValidationError = "INVALID_EVENT_ID" | "INVALID_PAYLOAD";

/** Validate normalized carrier webhook identifiers before using them as deduplication keys. */
export function validateCarrierWebhookInput(input: {
  eventId: string;
  trackingCode: string;
  status: string;
}): "valid" | CarrierWebhookValidationError {
  if (typeof input.eventId !== "string" || input.eventId.length < 1 || input.eventId.length > 255 ||
      input.eventId.trim() !== input.eventId || !/^[A-Za-z0-9._:/-]+$/.test(input.eventId)) {
    return "INVALID_EVENT_ID";
  }
  if (typeof input.trackingCode !== "string" || input.trackingCode.trim() !== input.trackingCode ||
      input.trackingCode.length < 1 || input.trackingCode.length > 128 ||
      typeof input.status !== "string" || input.status.trim() !== input.status ||
      input.status.length < 1 || input.status.length > 128) {
    return "INVALID_PAYLOAD";
  }
  return "valid";
}
