import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export type NotificationChannel = "email" | "sms";
export type NotificationDeliveryStatus = "delivered" | "bounced" | "complained" | "permanently_failed";
export type NotificationDeliveryEvent = {
  providerCode: string;
  eventId: string;
  outboxId: string;
  status: NotificationDeliveryStatus;
  timestamp: number;
  providerMessageId: string;
};

export function notificationWebhookCanonical(channel: NotificationChannel, event: NotificationDeliveryEvent): string {
  return JSON.stringify([channel, event.providerCode, event.eventId, event.outboxId, event.status,
    event.timestamp, event.providerMessageId]);
}

export function notificationWebhookPayloadHash(channel: NotificationChannel, event: NotificationDeliveryEvent): string {
  return createHash("sha256").update(notificationWebhookCanonical(channel, event)).digest("hex");
}

export function verifyNotificationWebhookSignature(
  channel: NotificationChannel, event: NotificationDeliveryEvent, secret: string, supplied: string
): boolean {
  if (!secret || !/^[a-f0-9]{64}$/i.test(supplied)) return false;
  const expected = createHmac("sha256", secret).update(notificationWebhookCanonical(channel, event)).digest();
  const actual = Buffer.from(supplied, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function notificationDeliveryTransition(current: string | null, incoming: NotificationDeliveryStatus): "apply" | "same" | "conflict" {
  if (!current || current === "pending") return "apply";
  if (current === incoming) return "same";
  return "conflict";
}
