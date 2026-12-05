import { describe, expect, it } from "vitest";
import { readBoundedStorageJsonObject, validateStoredEvidenceObject } from "./refund-dispute-evidence-storage-contract.js";

const prefix = "tenants/tenant-1/refund-disputes/dispute-1";
const sha256 = "a".repeat(64);

describe("refund dispute evidence storage gateway contract", () => {
  it("accepts bounded JSON objects and exact tenant/dispute-scoped object metadata", async () => {
    const response = new Response(JSON.stringify({ objectKey: `${prefix}/evidence.pdf`, sha256, sizeBytes: 12 }), {
      headers: { "content-type": "application/json" }
    });
    const body = await readBoundedStorageJsonObject(response);
    expect(validateStoredEvidenceObject({ objectKey: body.objectKey, expectedPrefix: prefix,
      expectedSha256: sha256, expectedSizeBytes: 12, sha256: body.sha256, sizeBytes: body.sizeBytes }))
      .toBe(`${prefix}/evidence.pdf`);
  });

  it("rejects non-JSON, arrays, malformed JSON and invalid UTF-8", async () => {
    await expect(readBoundedStorageJsonObject(new Response("{}", { headers: { "content-type": "text/plain" } })))
      .rejects.toThrow("DISPUTE_EVIDENCE_STORAGE_RESPONSE_CONTENT_TYPE_INVALID");
    await expect(readBoundedStorageJsonObject(new Response("[]", { headers: { "content-type": "application/json" } })))
      .rejects.toThrow("DISPUTE_EVIDENCE_STORAGE_RESPONSE_INVALID");
    await expect(readBoundedStorageJsonObject(new Response("{bad", { headers: { "content-type": "application/json" } })))
      .rejects.toThrow("DISPUTE_EVIDENCE_STORAGE_RESPONSE_INVALID_JSON");
    const invalidUtf8 = new Response(new Uint8Array([0xff]), { headers: { "content-type": "application/json" } });
    await expect(readBoundedStorageJsonObject(invalidUtf8)).rejects.toThrow("DISPUTE_EVIDENCE_STORAGE_RESPONSE_INVALID_UTF8");
  });

  it("enforces the response byte limit even without content-length", async () => {
    const oversized = new Response("x".repeat(1025), { headers: { "content-type": "application/json" } });
    await expect(readBoundedStorageJsonObject(oversized, 1024)).rejects.toThrow("DISPUTE_EVIDENCE_STORAGE_RESPONSE_TOO_LARGE");
    const declared = new Response("{}", { headers: { "content-type": "application/json", "content-length": "2048" } });
    await expect(readBoundedStorageJsonObject(declared, 1024)).rejects.toThrow("DISPUTE_EVIDENCE_STORAGE_RESPONSE_TOO_LARGE");
  });

  it("rejects traversal, encoded separators, wrong tenant prefix and metadata mismatch", () => {
    const base = { expectedPrefix: prefix, expectedSha256: sha256, expectedSizeBytes: 12, sha256, sizeBytes: 12 };
    for (const objectKey of [`${prefix}/../other`, `${prefix}/%2e%2e/other`, `${prefix}/%2fother`, `tenants/other/${prefix}/file`]) {
      expect(() => validateStoredEvidenceObject({ ...base, objectKey })).toThrow("DISPUTE_EVIDENCE_STORAGE_RESPONSE_INVALID");
    }
    expect(() => validateStoredEvidenceObject({ ...base, objectKey: `${prefix}/file`, sha256: "b".repeat(64) }))
      .toThrow("DISPUTE_EVIDENCE_STORAGE_RESPONSE_INVALID");
    expect(() => validateStoredEvidenceObject({ ...base, objectKey: `${prefix}/file`, sizeBytes: "12" }))
      .toThrow("DISPUTE_EVIDENCE_STORAGE_RESPONSE_INVALID");
  });
  it("rejects unsafe numeric Content-Length values", async () => {
    const response = new Response("{}", { headers: { "content-type": "application/json", "content-length": "9007199254740992" } });
    await expect(readBoundedStorageJsonObject(response)).rejects.toThrow("DISPUTE_EVIDENCE_STORAGE_RESPONSE_TOO_LARGE");
  });

  it("rejects primitive JSON values instead of treating them as evidence objects", async () => {
    for (const value of ["null", "42", "\\"text\\""]) {
      const response = new Response(value, { headers: { "content-type": "application/json" } });
      await expect(readBoundedStorageJsonObject(response)).rejects.toThrow("DISPUTE_EVIDENCE_STORAGE_RESPONSE_INVALID");
    }
  });

  it("rejects Unicode control and line separators in evidence object keys", () => {
    const base = { expectedPrefix: prefix, expectedSha256: sha256, expectedSizeBytes: 12, sha256, sizeBytes: 12 };
    for (const objectKey of [`${prefix}/bad\\u0085key`, `${prefix}/bad\\u2028key`, `${prefix}/%E2%80%A8`]) {
      expect(() => validateStoredEvidenceObject({ ...base, objectKey })).toThrow("DISPUTE_EVIDENCE_STORAGE_RESPONSE_INVALID");
    }
  });

  it("releases the response reader lock after a stream read failure", async () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) { controller.error(new Error("stream_failed")); }
    });
    const response = new Response(body, { headers: { "content-type": "application/json" } });
    await expect(readBoundedStorageJsonObject(response)).rejects.toThrow("stream_failed");
    expect(() => response.body!.getReader()).not.toThrow();
  });

});
