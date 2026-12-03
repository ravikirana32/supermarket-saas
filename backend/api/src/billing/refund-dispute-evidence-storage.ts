import { createHash } from "node:crypto";
import { QueryTypes } from "sequelize";
import { env } from "../config/env.js";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";
import { readBoundedStorageJsonObject, validateStoredEvidenceObject } from "./refund-dispute-evidence-storage-contract.js";

const MAX_BYTES = 640 * 1024;
const allowedTypes = new Set(["application/pdf", "image/jpeg", "image/png"]);
function fail(code: string, statusCode = 400): never {
  throw Object.assign(new Error(code), { statusCode });
}

export async function uploadRefundDisputeEvidence(tenantId: string, actorId: string, disputeId: string, input: {
  fileName: string; contentType: string; contentBase64: string; note: string;
}) {
  if (!env.REFUND_DISPUTE_EVIDENCE_STORAGE_URL || !env.REFUND_DISPUTE_EVIDENCE_STORAGE_TOKEN)
    fail("REFUND_DISPUTE_EVIDENCE_STORAGE_NOT_CONFIGURED", 503);
  if (!allowedTypes.has(input.contentType)) fail("UNSUPPORTED_DISPUTE_EVIDENCE_CONTENT_TYPE");
  if (input.note.trim().length < 5) fail("DISPUTE_EVIDENCE_NOTE_REQUIRED");
  const fileName = input.fileName.trim().replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120);
  if (!fileName || fileName === "." || fileName === "..") fail("INVALID_DISPUTE_EVIDENCE_FILE_NAME");
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(input.contentBase64))
    fail("INVALID_DISPUTE_EVIDENCE_BASE64");
  const bytes = Buffer.from(input.contentBase64, "base64");
  if (!bytes.length || bytes.length > MAX_BYTES || bytes.toString("base64") !== input.contentBase64)
    fail("DISPUTE_EVIDENCE_FILE_SIZE_OR_ENCODING_INVALID");
  const signature = input.contentType === "application/pdf" ? bytes.subarray(0, 5).toString() === "%PDF-"
    : input.contentType === "image/png" ? bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
    : bytes.subarray(0, 3).equals(Buffer.from([0xff,0xd8,0xff]));
  if (!signature) fail("DISPUTE_EVIDENCE_CONTENT_SIGNATURE_MISMATCH");
  await withTenantTransaction(tenantId, async tx => {
    const existingDispute = await sequelize.query<any>(`SELECT id,status FROM billing.refund_disputes
      WHERE tenant_id=:tenantId AND id=:disputeId`,
      { replacements: { tenantId, disputeId }, type: QueryTypes.SELECT, transaction: tx });
    if (!existingDispute.length) fail("REFUND_DISPUTE_NOT_FOUND", 404);
    if (existingDispute[0].status === "closed") fail("CLOSED_DISPUTE_CANNOT_ACCEPT_EVIDENCE");
  });
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const idempotencyKey = `refund-dispute-evidence:${tenantId}:${disputeId}:${sha256}`;
  const endpoint = new URL("/objects", env.REFUND_DISPUTE_EVIDENCE_STORAGE_URL);
  if (endpoint.protocol !== "https:" && !(env.NODE_ENV === "development" && ["localhost", "127.0.0.1"].includes(endpoint.hostname)))
    fail("DISPUTE_EVIDENCE_STORAGE_MUST_USE_HTTPS", 503);
  const objectPrefix = `tenants/${tenantId}/refund-disputes/${disputeId}`;
  const response = await fetch(endpoint, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(15000),
    headers: { "content-type": "application/json", authorization: `Bearer ${env.REFUND_DISPUTE_EVIDENCE_STORAGE_TOKEN}`, "idempotency-key": idempotencyKey },
    body: JSON.stringify({ tenantId, objectPrefix, fileName, contentType: input.contentType,
      sizeBytes: bytes.length, sha256, contentBase64: input.contentBase64 })
  });
  if (!response.ok) fail("DISPUTE_EVIDENCE_STORAGE_REJECTED", 502);
  let stored: Record<string, unknown>;
  try { stored = await readBoundedStorageJsonObject(response); }
  catch (error) {
    const code = error instanceof Error ? error.message : "DISPUTE_EVIDENCE_STORAGE_RESPONSE_INVALID";
    fail(code, 502);
  }
  let objectKey: string;
  try {
    objectKey = validateStoredEvidenceObject({ objectKey: stored.objectKey, expectedPrefix: objectPrefix,
      expectedSha256: sha256, expectedSizeBytes: bytes.length, sha256: stored.sha256, sizeBytes: stored.sizeBytes });
  } catch { fail("DISPUTE_EVIDENCE_STORAGE_RESPONSE_INVALID", 502); }

  return withTenantTransaction(tenantId, async tx => {
    const disputes = await sequelize.query<any>(`SELECT id,status FROM billing.refund_disputes
      WHERE tenant_id=:tenantId AND id=:disputeId FOR UPDATE`,
      { replacements: { tenantId, disputeId }, type: QueryTypes.SELECT, transaction: tx });
    if (!disputes.length) fail("REFUND_DISPUTE_NOT_FOUND", 404);
    if (disputes[0].status === "closed") fail("CLOSED_DISPUTE_CANNOT_ACCEPT_EVIDENCE");
    const rows = await sequelize.query<any>(`INSERT INTO billing.refund_dispute_evidence_files
      (tenant_id,dispute_id,uploaded_by,object_key,file_name,content_type,size_bytes,sha256,note)
      VALUES(:tenantId,:disputeId,:actor,:objectKey,:fileName,:contentType,:sizeBytes,:sha256,:note)
      ON CONFLICT(tenant_id,dispute_id,sha256) DO NOTHING
      RETURNING id,object_key,file_name,content_type,size_bytes,sha256,created_at`,
      { replacements: { tenantId, disputeId, actor: actorId, objectKey, fileName,
        contentType: input.contentType, sizeBytes: bytes.length, sha256, note: input.note.trim() },
        type: QueryTypes.SELECT, transaction: tx });
    if (!rows.length) {
      const existing = await sequelize.query<any>(`SELECT id,object_key,file_name,content_type,size_bytes,sha256,created_at
        FROM billing.refund_dispute_evidence_files WHERE tenant_id=:tenantId AND dispute_id=:disputeId AND sha256=:sha256`,
        { replacements: { tenantId, disputeId, sha256 }, type: QueryTypes.SELECT, transaction: tx });
      return { ...existing[0], replayed: true };
    }
    await sequelize.query(`INSERT INTO billing.refund_dispute_events
      (tenant_id,dispute_id,actor_id,event_type,note,evidence_reference)
      VALUES(:tenantId,:disputeId,:actor,'evidence_file_uploaded',:note,:objectKey)`,
      { replacements: { tenantId, disputeId, actor: actorId, note: input.note.trim(), objectKey }, transaction: tx });
    return { ...rows[0], replayed: false };
  });
}


/** Tenant-scoped evidence metadata for the dispute operator workspace. */
export async function listRefundDisputeEvidenceFiles(tenantId: string, disputeId: string) {
  return withTenantTransaction(tenantId, async tx => {
    const disputes = await sequelize.query<any>(`SELECT id FROM billing.refund_disputes
      WHERE tenant_id=:tenantId AND id=:disputeId`,
      { replacements: { tenantId, disputeId }, type: QueryTypes.SELECT, transaction: tx });
    if (!disputes.length) fail("REFUND_DISPUTE_NOT_FOUND", 404);
    return sequelize.query<any>(`SELECT id,file_name,content_type,size_bytes,sha256,note,uploaded_by,created_at
      FROM billing.refund_dispute_evidence_files WHERE tenant_id=:tenantId AND dispute_id=:disputeId
      ORDER BY created_at,id`,
      { replacements: { tenantId, disputeId }, type: QueryTypes.SELECT, transaction: tx });
  });
}


/** Exact-object deletion is idempotent and requires the storage gateway to echo the object identity. */
export async function deleteStoredEvidenceObject(objectKey:string,sha256:string,idempotencyKey:string){
 if(!env.REFUND_DISPUTE_EVIDENCE_STORAGE_URL||!env.REFUND_DISPUTE_EVIDENCE_STORAGE_TOKEN)fail("REFUND_DISPUTE_EVIDENCE_STORAGE_NOT_CONFIGURED",503);
 if(!objectKey.startsWith("tenants/")||!/^[a-f0-9]{64}$/.test(sha256)||idempotencyKey.length<24)fail("INVALID_DISPUTE_EVIDENCE_DELETE_IDENTITY",400);
 const base=new URL(env.REFUND_DISPUTE_EVIDENCE_STORAGE_URL);
 if(base.protocol!=="https:"&&!(env.NODE_ENV==="development"&&["localhost","127.0.0.1"].includes(base.hostname)))fail("DISPUTE_EVIDENCE_STORAGE_MUST_USE_HTTPS",503);
 const response=await fetch(new URL("/objects/delete",base),{method:"POST",redirect:"error",signal:AbortSignal.timeout(15000),headers:{"content-type":"application/json",authorization:"Bearer "+env.REFUND_DISPUTE_EVIDENCE_STORAGE_TOKEN,"idempotency-key":idempotencyKey},body:JSON.stringify({objectKey,sha256})});
 if(!response.ok){await response.body?.cancel().catch(()=>undefined);fail("DISPUTE_EVIDENCE_STORAGE_DELETE_REJECTED",502);}
 let body:Record<string,unknown>;try{body=await readBoundedStorageJsonObject(response,8192);}catch{fail("DISPUTE_EVIDENCE_STORAGE_DELETE_RESPONSE_INVALID",502);}
 if(body.deleted!==true||body.objectKey!==objectKey||body.sha256!==sha256)fail("DISPUTE_EVIDENCE_STORAGE_DELETE_IDENTITY_MISMATCH",502);
 return {deleted:true,objectKey,sha256};
}