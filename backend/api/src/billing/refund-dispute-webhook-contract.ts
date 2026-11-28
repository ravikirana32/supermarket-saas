import { createHmac, timingSafeEqual } from "node:crypto";

export function verifyRefundDisputeWebhookSignature(rawBody: Buffer, signatureHeader: string, secret: string): boolean {
  const signature = signatureHeader.replace(/^sha256=/i, "").toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(signature) || secret.length < 32) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  const supplied = Buffer.from(signature, "hex");
  return supplied.length === expected.length && timingSafeEqual(expected, supplied);
}
