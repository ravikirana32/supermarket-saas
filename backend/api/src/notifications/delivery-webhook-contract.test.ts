import { describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import {
  notificationDeliveryTransition, notificationWebhookCanonical, notificationWebhookPayloadHash, verifyNotificationWebhookSignature,
  type NotificationDeliveryEvent
} from "./delivery-webhook-contract.js";

const event: NotificationDeliveryEvent = {
  providerCode: "mail-provider-a", eventId: "evt_123", outboxId: "2d4c9f25-bca8-4b1e-9b30-4dfc2a66f5b0",
  status: "delivered", timestamp: 1795600000, providerMessageId: "msg_123"
};

describe("notification delivery webhook contract", () => {
  it("binds the channel and provider message ID into the signed canonical payload", () => {
    expect(notificationWebhookCanonical("email", event)).not.toBe(notificationWebhookCanonical("sms", event));
    expect(notificationWebhookPayloadHash("email", event)).not.toBe(notificationWebhookPayloadHash("sms", event));
  });

  it("accepts a valid channel-specific HMAC signature", () => {
    const secret = "test-secret";
    const signature = createHmac("sha256", secret).update(notificationWebhookCanonical("sms", event)).digest("hex");
    expect(verifyNotificationWebhookSignature("sms", event, secret, signature)).toBe(true);
    expect(verifyNotificationWebhookSignature("email", event, secret, signature)).toBe(false);
  });

  it("rejects malformed and tampered signatures", () => {
    expect(verifyNotificationWebhookSignature("email", event, "secret", "not-hex")).toBe(false);
    const signature = createHmac("sha256", "secret").update(notificationWebhookCanonical("email", event)).digest("hex");
    expect(verifyNotificationWebhookSignature("email", { ...event, status: "bounced" }, "secret", signature)).toBe(false);
  });

  it("binds provider identity into the signed canonical payload", () => {
    expect(notificationWebhookCanonical("email", event)).not.toBe(notificationWebhookCanonical("email", { ...event, providerCode: "other-provider" }));
  });

  it("allows only pending-to-terminal and exact terminal replay transitions", () => {
    expect(notificationDeliveryTransition("pending", "delivered")).toBe("apply");
    expect(notificationDeliveryTransition("delivered", "delivered")).toBe("same");
    expect(notificationDeliveryTransition("delivered", "bounced")).toBe("conflict");
    expect(notificationDeliveryTransition("bounced", "permanently_failed")).toBe("conflict");
  });

  it("changes payload identity when event data changes", () => {
    expect(notificationWebhookPayloadHash("email", event))
      .not.toBe(notificationWebhookPayloadHash("email", { ...event, status: "bounced" }));
  });
});
