import { createHash } from "node:crypto";

const allowedRoles = new Set(["platform_security", "platform_operations"]);
const stable = value => {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stable(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
};
const digest = value => createHash("sha256").update(value).digest("hex");
const safeActor = actor => {
  if (!actor?.id || !allowedRoles.has(actor.role)) throw new Error("AUTHORIZED_PLATFORM_ACTOR_REQUIRED");
  return { id: String(actor.id), role: actor.role };
};

/**
 * Durable PostgreSQL repository. `db` must expose sequelize-compatible
 * query(sql, {replacements, transaction, type}) and transaction(callback).
 * Callers must pass an authenticated actor from the established auth middleware.
 * This module never resolves secret references or enables production traffic.
 */
export function createDurableEvidenceProviderGovernance({ db, queryTypes = {} }) {
  if (!db?.transaction || !db?.query) throw new Error("DATABASE_ADAPTER_REQUIRED");
  const select = queryTypes.SELECT ?? "SELECT";
  async function appendEvent(tx, providerCode, actor, eventType, details) {
    const rows = await db.query(
      "SELECT sequence_no, event_hash FROM public.evidence_provider_governance_events WHERE provider_code=:providerCode ORDER BY sequence_no DESC LIMIT 1 FOR UPDATE",
      { replacements: { providerCode }, transaction: tx, type: select });
    const previous = rows[0] ?? null;
    const sequenceNo = Number(previous?.sequence_no ?? 0) + 1;
    const payload = stable({ providerCode, sequenceNo, eventType, actorId: actor.id, actorRole: actor.role, details });
    const eventHash = digest(`${previous?.event_hash ?? ""}:${payload}`);
    await db.query(
      `INSERT INTO public.evidence_provider_governance_events
       (provider_code, sequence_no, event_type, actor_id, actor_role, details, previous_hash, event_hash)
       VALUES (:providerCode,:sequenceNo,:eventType,:actorId,:actorRole,CAST(:details AS jsonb),:previousHash,:eventHash)`,
      { replacements: { providerCode, sequenceNo, eventType, actorId: actor.id, actorRole: actor.role,
        details: JSON.stringify(details ?? {}), previousHash: previous?.event_hash ?? null, eventHash }, transaction: tx });
    return { sequenceNo, eventHash };
  }
  return Object.freeze({
    async submitDossier({ providerCode, dossier, actor }) {
      const a = safeActor(actor);
      if (!/^([a-z][a-z0-9_-]{1,63})$/.test(providerCode) || !dossier || typeof dossier !== "object")
        throw new Error("INVALID_PROVIDER_DOSSIER");
      if (!/^secret:\/\/[a-zA-Z0-9._/-]{3,240}$/.test(dossier.credentialReference ?? ""))
        throw new Error("INVALID_CREDENTIAL_REFERENCE");
      return db.transaction(async tx => {
        await db.query(
          `INSERT INTO public.evidence_provider_governance(provider_code,state,dossier,credential_reference,updated_by)
           VALUES (:providerCode,'submitted',CAST(:dossier AS jsonb),:credentialReference,:actorId)
           ON CONFLICT(provider_code) DO UPDATE SET state='submitted', dossier=EXCLUDED.dossier,
           credential_reference=EXCLUDED.credential_reference, sandbox_certificate_digest=NULL,
           production_revoked=false, updated_at=now(), updated_by=EXCLUDED.updated_by`,
          { replacements: { providerCode, dossier: JSON.stringify({ ...dossier, productionEnabled: false }),
            credentialReference: dossier.credentialReference, actorId: a.id }, transaction: tx });
        await appendEvent(tx, providerCode, a, "provider_dossier_submitted", { providerCode });
        return { providerCode, state: "submitted", productionEnabled: false };
      });
    },
    async recordSandboxCertification({ providerCode, certificateDigest, checksPassed, actor }) {
      const a = safeActor(actor);
      if (!/^[a-f0-9]{64}$/.test(certificateDigest ?? "") || checksPassed !== true)
        throw new Error("SANDBOX_CERTIFICATION_INCOMPLETE");
      return db.transaction(async tx => {
        const rows = await db.query("SELECT state FROM public.evidence_provider_governance WHERE provider_code=:providerCode FOR UPDATE",
          { replacements: { providerCode }, transaction: tx, type: select });
        if (!rows.length || !["submitted","sandbox_certified","security_review"].includes(rows[0].state))
          throw new Error("DOSSIER_NOT_SUBMITTED");
        await db.query("UPDATE public.evidence_provider_governance SET state='sandbox_certified',sandbox_certificate_digest=:certificateDigest,updated_at=now(),updated_by=:actorId WHERE provider_code=:providerCode",
          { replacements: { providerCode, certificateDigest, actorId: a.id }, transaction: tx });
        await db.query("DELETE FROM public.evidence_provider_approvals WHERE provider_code=:providerCode",
          { replacements: { providerCode }, transaction: tx });
        await appendEvent(tx, providerCode, a, "sandbox_certification_recorded", { certificateDigest });
        return { providerCode, state: "sandbox_certified", productionEnabled: false };
      });
    },
    async approve({ providerCode, decision, note = "", actor }) {
      const a = safeActor(actor);
      if (!["approve","reject"].includes(decision) || String(note).length > 1000) throw new Error("INVALID_APPROVAL");
      return db.transaction(async tx => {
        const rows = await db.query("SELECT state,credential_version,sandbox_certificate_digest FROM public.evidence_provider_governance WHERE provider_code=:providerCode FOR UPDATE",
          { replacements: { providerCode }, transaction: tx, type: select });
        const p = rows[0];
        if (!p || !["sandbox_certified","security_review"].includes(p.state) || !p.sandbox_certificate_digest)
          throw new Error("SANDBOX_CERTIFICATION_REQUIRED");
        const credentialVersion = Number(p.credential_version);
        const existing = await db.query("SELECT actor_id,actor_role FROM public.evidence_provider_approvals WHERE provider_code=:providerCode AND credential_version=:credentialVersion",
          { replacements: { providerCode, credentialVersion }, transaction: tx, type: select });
        const priorApprovals = [...existing];
        if (priorApprovals.some(x => x.actor_id === a.id || x.actor_role === a.role)) throw new Error("DUPLICATE_APPROVER");
        await db.query("INSERT INTO public.evidence_provider_approvals(provider_code,actor_id,actor_role,decision,note,credential_version) VALUES (:providerCode,:actorId,:actorRole,:decision,:note,:credentialVersion)",
          { replacements: { providerCode, actorId: a.id, actorRole: a.role, decision, note: String(note).slice(0,1000), credentialVersion }, transaction: tx });
        let state = decision === "reject" ? "rejected" : "security_review";
        if (decision === "approve" && priorApprovals.length === 1 &&
            existing[0].actor_role !== a.role && existing[0].actor_id !== a.id) state = "production_approved";
        await db.query("UPDATE public.evidence_provider_governance SET state=:state,updated_at=now(),updated_by=:actorId WHERE provider_code=:providerCode",
          { replacements: { providerCode, state, actorId: a.id }, transaction: tx });
        await appendEvent(tx, providerCode, a, decision === "approve" ? "production_approval_granted" : "production_approval_rejected", { decision, note: String(note).slice(0,1000), state });
        return { providerCode, state, productionEnabled: false };
      });
    },
    async revoke({ providerCode, reason, actor }) {
      const a = safeActor(actor);
      if (typeof reason !== "string" || reason.trim().length < 8) throw new Error("REVOCATION_REASON_REQUIRED");
      return db.transaction(async tx => {
        const providerRows = await db.query("SELECT provider_code FROM public.evidence_provider_governance WHERE provider_code=:providerCode FOR UPDATE",
          { replacements: { providerCode }, transaction: tx, type: select });
        if (!providerRows.length) throw new Error("EVIDENCE_PROVIDER_NOT_FOUND");
        await db.query("UPDATE public.evidence_provider_governance SET state='revoked',production_revoked=true,updated_at=now(),updated_by=:actorId WHERE provider_code=:providerCode",
          { replacements: { providerCode, actorId: a.id }, transaction: tx });
        await db.query("DELETE FROM public.evidence_provider_approvals WHERE provider_code=:providerCode",
          { replacements: { providerCode }, transaction: tx });
        await appendEvent(tx, providerCode, a, "production_access_revoked", { reason: reason.trim().slice(0,1000) });
        return { providerCode, state: "revoked", productionEnabled: false };
      });
    },
    async list() {
      return db.query("SELECT provider_code,state,credential_version,production_revoked,updated_at,updated_by,sandbox_certificate_digest FROM public.evidence_provider_governance ORDER BY updated_at DESC",
        { type: select });
    },
    async audit(providerCode) {
      return db.query("SELECT sequence_no,event_type,actor_id,actor_role,details,previous_hash,event_hash,occurred_at FROM public.evidence_provider_governance_events WHERE provider_code=:providerCode ORDER BY sequence_no",
        { replacements: { providerCode }, type: select });
    }
  });
}
