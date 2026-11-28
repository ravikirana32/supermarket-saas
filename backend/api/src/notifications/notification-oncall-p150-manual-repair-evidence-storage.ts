import { createHash } from "node:crypto";
import { env } from "../config/env.js";
import { readBoundedStorageJsonObject, validateStoredEvidenceObject } from "../billing/refund-dispute-evidence-storage-contract.js";

const MAX_BYTES = 640 * 1024;
const allowedTypes = new Set(["application/pdf", "image/jpeg", "image/png"]);
function fail(code: string, statusCode = 400): never {
  throw Object.assign(new Error(code), { statusCode });
}

export async function storeManualRepairEvidence(taskId: string, input: {
  fileName: string; contentType: string; contentBase64: string;
}) {
  if (!env.REFUND_DISPUTE_EVIDENCE_STORAGE_URL || !env.REFUND_DISPUTE_EVIDENCE_STORAGE_TOKEN)
    fail("MANUAL_REPAIR_EVIDENCE_STORAGE_NOT_CONFIGURED", 503);
  if (!allowedTypes.has(input.contentType)) fail("UNSUPPORTED_MANUAL_REPAIR_EVIDENCE_CONTENT_TYPE");
  const fileName = input.fileName.trim().replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120);
  if (!fileName || fileName === "." || fileName === "..") fail("INVALID_MANUAL_REPAIR_EVIDENCE_FILE_NAME");
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(input.contentBase64))
    fail("INVALID_MANUAL_REPAIR_EVIDENCE_BASE64");
  const bytes = Buffer.from(input.contentBase64, "base64");
  if (!bytes.length || bytes.length > MAX_BYTES || bytes.toString("base64") !== input.contentBase64)
    fail("MANUAL_REPAIR_EVIDENCE_FILE_SIZE_OR_ENCODING_INVALID");
  const signature = input.contentType === "application/pdf" ? bytes.subarray(0, 5).toString() === "%PDF-"
    : input.contentType === "image/png" ? bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
    : bytes.subarray(0, 3).equals(Buffer.from([0xff,0xd8,0xff]));
  if (!signature) fail("MANUAL_REPAIR_EVIDENCE_CONTENT_SIGNATURE_MISMATCH");
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const objectPrefix = `platform/manual-repairs/${taskId}`;
  const endpoint = new URL("/objects", env.REFUND_DISPUTE_EVIDENCE_STORAGE_URL);
  if (endpoint.protocol !== "https:" &&
      !(env.NODE_ENV === "development" && ["localhost", "127.0.0.1"].includes(endpoint.hostname)))
    fail("MANUAL_REPAIR_EVIDENCE_STORAGE_MUST_USE_HTTPS", 503);
  const response = await fetch(endpoint, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(15000),
    headers: { "content-type": "application/json", authorization: `Bearer ${env.REFUND_DISPUTE_EVIDENCE_STORAGE_TOKEN}`,
      "idempotency-key": `manual-repair-evidence:${taskId}:${sha256}` },
    body: JSON.stringify({ objectPrefix, fileName, contentType: input.contentType,
      sizeBytes: bytes.length, sha256, contentBase64: input.contentBase64 })
  });
  if (!response.ok) fail("MANUAL_REPAIR_EVIDENCE_STORAGE_REJECTED", 502);
  let stored: Record<string, unknown>;
  try { stored = await readBoundedStorageJsonObject(response); }
  catch { fail("MANUAL_REPAIR_EVIDENCE_STORAGE_RESPONSE_INVALID", 502); }
  let objectKey: string;
  try {
    objectKey = validateStoredEvidenceObject({ objectKey: stored.objectKey, expectedPrefix: objectPrefix,
      expectedSha256: sha256, expectedSizeBytes: bytes.length, sha256: stored.sha256, sizeBytes: stored.sizeBytes });
  } catch { fail("MANUAL_REPAIR_EVIDENCE_STORAGE_RESPONSE_INVALID", 502); }
  return { objectKey, sha256, sizeBytes: bytes.length, contentType: input.contentType, fileName };
}
