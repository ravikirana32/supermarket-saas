import { afterEach, describe, expect, it, vi } from "vitest";
import { lookupEvidenceSubmissionAtProvider, submitEvidenceToProvider } from "./refund-dispute-evidence-provider-client.js";

const adapter = { baseUrl: "https://provider.example", apiToken: "provider-token-12345678901234567890",
  acceptedStatuses: ["received"], rejectedStatuses: ["declined"], pendingStatuses: ["queued"], notFoundStatuses: ["absent"] };
const input = { providerDisputeId: "dispute-1", evidence: [{ fileName: "receipt.pdf", contentType: "application/pdf",
  sizeBytes: 10, sha256: "a".repeat(64), note: "receipt", downloadUrl: "https://storage.example/evidence" }],
  note: "Submitting evidence", idempotencyKey: "tenant-dispute-evidence-key" };

describe("refund dispute evidence provider HTTP client", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends a stable idempotency key and accepts only an explicit accepted response", async () => {
    const fetchMock = vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
      expect(init?.method).toBe("POST");
      expect(new Headers(init?.headers).get("idempotency-key")).toBe(input.idempotencyKey);
      return new Response(JSON.stringify({ status: "received", submissionId: "provider-sub-1" }),
        { status: 200, headers: { "content-type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    await expect(submitEvidenceToProvider(adapter, input)).resolves.toMatchObject({
      outcome: "accepted", providerSubmissionId: "provider-sub-1", statusCode: 200
    });
  });

  it("keeps conflicts and malformed 2xx responses ambiguous", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ submissionId: "provider-sub-1" }), {
      status: 409, headers: { "content-type": "application/json" }
    })));
    await expect(submitEvidenceToProvider(adapter, input)).resolves.toMatchObject({ outcome: "unknown", providerSubmissionId: "provider-sub-1" });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{broken", { status: 200, headers: { "content-type": "application/json" } })));
    await expect(submitEvidenceToProvider(adapter, input)).resolves.toMatchObject({ outcome: "unknown", providerSubmissionId: null });
  });

  it("checks provider submission identity during read-only reconciliation", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ status: "received", submissionId: "different" }), {
      status: 200, headers: { "content-type": "application/json" }
    })));
    await expect(lookupEvidenceSubmissionAtProvider(adapter, { providerDisputeId: "dispute-1", providerSubmissionId: "expected" }))
      .rejects.toThrow("PROVIDER_EVIDENCE_STATUS_IDENTITY_MISMATCH");
  });
});
