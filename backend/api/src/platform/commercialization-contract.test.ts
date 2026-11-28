import { describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { verifyProviderSignature } from "./commercialization-service.js";

describe("P30 subscription provider callback signature", () => {
  const secret = "test-only-secret";
  const raw = Buffer.from('{"eventId":"evt-123","status":"paid"}');
  const signature = createHmac("sha256", secret).update(raw).digest("hex");

  it("accepts a valid raw-body HMAC", async () => {
    await expect(verifyProviderSignature(raw, signature, secret)).resolves.toBe(true);
  });

  it("rejects a modified body", async () => {
    await expect(verifyProviderSignature(Buffer.from('{"eventId":"evt-123","status":"failed"}'), signature, secret)).resolves.toBe(false);
  });

  it("rejects malformed signatures and absent raw bodies", async () => {
    await expect(verifyProviderSignature(raw, "not-a-signature", secret)).resolves.toBe(false);
    await expect(verifyProviderSignature(undefined, signature, secret)).resolves.toBe(false);
  });
});
