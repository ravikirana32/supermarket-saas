import { describe, expect, it } from "vitest";
import { classifyEvidenceSubmissionHttpStatus, isValidProviderSubmissionId,
  normalizeEvidenceSubmissionStatus, parseEvidenceSubmissionAdapters } from "./refund-dispute-evidence-submission-contract.js";

const token = "x".repeat(32);

describe("refund dispute evidence submission provider contract", () => {
  it("normalizes provider-specific accepted, rejected, pending and not-found aliases", () => {
    const [profile] = Object.values(parseEvidenceSubmissionAdapters(JSON.stringify({ provider: {
      baseUrl: "https://provider.example", apiToken: token, acceptedStatuses: ["done"],
      rejectedStatuses: ["decline"], pendingStatuses: ["review"], notFoundStatuses: ["missing"]
    } }), false));
    expect(normalizeEvidenceSubmissionStatus("DONE", profile)).toBe("accepted");
    expect(normalizeEvidenceSubmissionStatus("decline", profile)).toBe("rejected");
    expect(normalizeEvidenceSubmissionStatus("review", profile)).toBe("pending");
    expect(normalizeEvidenceSubmissionStatus("missing", profile)).toBe("not_found");
    expect(normalizeEvidenceSubmissionStatus("future", profile)).toBe("unknown");
  });

  it("keeps ambiguous HTTP outcomes out of definitive failure", () => {
    expect(classifyEvidenceSubmissionHttpStatus(200)).toBe("accepted");
    for (const status of [408, 409, 425, 429, 500, 503, 302, 199])
      expect(classifyEvidenceSubmissionHttpStatus(status)).toBe("ambiguous");
    for (const status of [400, 401, 403, 404, 422])
      expect(classifyEvidenceSubmissionHttpStatus(status)).toBe("rejected");
  });

  it("validates adapter URLs, tokens, provider keys and status alias uniqueness", () => {
    expect(() => parseEvidenceSubmissionAdapters("{", false)).toThrow();
    expect(() => parseEvidenceSubmissionAdapters(JSON.stringify({ Provider: { baseUrl: "https://provider.example", apiToken: token } }), false)).toThrow();
    expect(() => parseEvidenceSubmissionAdapters(JSON.stringify({ provider: { baseUrl: "https://user:pass@provider.example", apiToken: token } }), false)).toThrow();
    expect(() => parseEvidenceSubmissionAdapters(JSON.stringify({ provider: { baseUrl: "http://provider.example", apiToken: token } }), false)).toThrow();
    expect(() => parseEvidenceSubmissionAdapters(JSON.stringify({ provider: { baseUrl: "https://provider.example", apiToken: token, extra: true } }), false)).toThrow();
    expect(() => parseEvidenceSubmissionAdapters(JSON.stringify({ provider: { baseUrl: "https://provider.example", apiToken: token,
      acceptedStatuses: ["same"], rejectedStatuses: ["same"] } }), false)).toThrow();
  });

  it("accepts only bounded printable provider submission identifiers", () => {
    expect(isValidProviderSubmissionId("sub_123")).toBe(true);
    for (const value of ["", " sub", "sub ", "sub\n1", "x".repeat(181), 1, null])
      expect(isValidProviderSubmissionId(value)).toBe(false);
  });
});
