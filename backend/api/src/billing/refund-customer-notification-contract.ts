export type RefundCustomerNotificationStatus = "confirmed" | "failed";

export function refundCustomerNotificationKey(refundIntentId: string, status: RefundCustomerNotificationStatus): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(refundIntentId))
    throw new Error("INVALID_REFUND_INTENT_ID");
  if (status !== "confirmed" && status !== "failed") throw new Error("INVALID_REFUND_NOTIFICATION_STATUS");
  return `pos-refund-status:${refundIntentId}:${status}`;
}

export function refundCustomerNotificationChannel(email: string | null, phone: string | null): "email" | "sms" | null {
  if (email?.trim()) return "email";
  if (phone?.trim()) return "sms";
  return null;
}
