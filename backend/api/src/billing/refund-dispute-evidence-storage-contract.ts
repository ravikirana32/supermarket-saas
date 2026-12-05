const DEFAULT_MAX_RESPONSE_BYTES = 16 * 1024;

function fail(code: string): never {
  throw Object.assign(new Error(code), { code });
}

/** Read a JSON object from an untrusted storage gateway with a hard streamed byte limit. */
export async function readBoundedStorageJsonObject(
  response: Response,
  maxBytes = DEFAULT_MAX_RESPONSE_BYTES
): Promise<Record<string, unknown>> {
  const contentType = response.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase();
  if (!contentType || !(contentType === "application/json" || contentType.endsWith("+json"))) {
    await response.body?.cancel().catch(() => undefined);
    fail("DISPUTE_EVIDENCE_STORAGE_RESPONSE_CONTENT_TYPE_INVALID");
  }

  const declaredLength = response.headers.get("content-length");
  if (declaredLength !== null) {
    if (!/^\d+$/.test(declaredLength) || !Number.isSafeInteger(Number(declaredLength)) || Number(declaredLength) > maxBytes) {
      await response.body?.cancel().catch(() => undefined);
      fail("DISPUTE_EVIDENCE_STORAGE_RESPONSE_TOO_LARGE");
    }
  }
  if (!response.body) fail("DISPUTE_EVIDENCE_STORAGE_RESPONSE_INVALID");

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        fail("DISPUTE_EVIDENCE_STORAGE_RESPONSE_TOO_LARGE");
      }
      chunks.push(value);
    }
  } catch (error) {
    try { await reader.cancel(); } catch { /* Preserve the primary stream-read error. */ }
    throw error;
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  let text: string;
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
  catch { fail("DISPUTE_EVIDENCE_STORAGE_RESPONSE_INVALID_UTF8"); }
  let parsed: unknown;
  try { parsed = JSON.parse(text!); }
  catch { fail("DISPUTE_EVIDENCE_STORAGE_RESPONSE_INVALID_JSON"); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
    fail("DISPUTE_EVIDENCE_STORAGE_RESPONSE_INVALID");
  return parsed as Record<string, unknown>;
}

export function validateStoredEvidenceObject(input: {
  objectKey: unknown; expectedPrefix: string; expectedSha256: string; expectedSizeBytes: number;
  sha256: unknown; sizeBytes: unknown;
}): string {
  if (typeof input.objectKey !== "string" || input.objectKey.length > 512 ||
      !input.objectKey.startsWith(`${input.expectedPrefix}/`) ||
      input.objectKey.includes("\\") || /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(input.objectKey))
    fail("DISPUTE_EVIDENCE_STORAGE_RESPONSE_INVALID");
  const segments = input.objectKey.split("/");
  if (segments.some(segment => !segment || segment === "." || segment === ".."))
    fail("DISPUTE_EVIDENCE_STORAGE_RESPONSE_INVALID");
  for (const segment of segments) {
    let decoded: string;
    try { decoded = decodeURIComponent(segment); }
    catch { fail("DISPUTE_EVIDENCE_STORAGE_RESPONSE_INVALID"); }
    if (decoded === "." || decoded === ".." || decoded.includes("/") || decoded.includes("\\") ||
        /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(decoded!)) fail("DISPUTE_EVIDENCE_STORAGE_RESPONSE_INVALID");
  }
  if (input.sha256 !== input.expectedSha256 || !/^[a-f0-9]{64}$/.test(input.expectedSha256) ||
      !Number.isSafeInteger(input.sizeBytes) || input.sizeBytes !== input.expectedSizeBytes)
    fail("DISPUTE_EVIDENCE_STORAGE_RESPONSE_INVALID");
  return input.objectKey;
}
