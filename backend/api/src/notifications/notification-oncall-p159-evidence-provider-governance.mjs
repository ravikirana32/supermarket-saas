import { createHash, randomUUID } from "node:crypto";
import { validateEvidenceProviderDossier } from "./notification-oncall-p157-evidence-provider-onboarding.mjs";

const SECRET_REF = /^secret:\/\/[a-zA-Z0-9._/-]{3,240}$/;
const actorId = actor => typeof actor?.id === "string" && actor.id.trim().length >= 2 &&
  actor.id.length <= 120 ? actor.id.trim() : null;
const roleAllowed = actor => ["platform_security", "platform_operations"].includes(actor?.role);
const safeNote = value => typeof value === "string" ? value.trim().slice(0, 1000) : "";

export class EvidenceProviderGovernanceError extends Error {
  constructor(code) { super(code); this.name = "EvidenceProviderGovernanceError"; this.code = code; }
}

/**
 * In-memory reference state machine for provider approval and credential lifecycle.
 * Production persistence must use an append-only durable store with transaction locks.
 * This module never resolves or stores credential values.
 */
export function createEvidenceProviderGovernance({ now = () => new Date().toISOString() } = {}) {
  let dossier = null;
  let state = "unregistered";
  let sandboxCertificate = null;
  let approvals = [];
  let pendingCredentialReference = null;
  let credentialVersion = 0;
  let events = [];
  let productionRevoked = false;

  const emit = (type, actor, details = {}) => {
    const event = Object.freeze({
      eventId: randomUUID(), sequence: events.length + 1, type,
      actorId: actorId(actor), actorRole: actor?.role ?? null, occurredAt: now(),
      details: Object.freeze({ ...details })
    });
    events = [...events, event];
    return event;
  };
  const requireActor = actor => {
    if (!actorId(actor) || !roleAllowed(actor)) throw new EvidenceProviderGovernanceError("AUTHORIZED_PLATFORM_ACTOR_REQUIRED");
  };
  const snapshot = () => Object.freeze({
    state, providerCode: dossier?.providerCode ?? null, credentialVersion,
    credentialReferenceConfigured: Boolean(dossier?.credentialReference),
    pendingCredentialRotation: Boolean(pendingCredentialReference),
    sandboxCertified: sandboxCertificate?.passed === true,
    approvals: approvals.map(x => ({ actorId: x.actorId, actorRole: x.actorRole, decision: x.decision })),
    productionRevoked, eventCount: events.length,
    productionEnabled: false
  });

  return Object.freeze({
    submitDossier(value, actor) {
      requireActor(actor);
      const validated = validateEvidenceProviderDossier({ ...value, productionEnabled: false });
      if (validated.status !== "ready_for_security_review")
        throw new EvidenceProviderGovernanceError("PROVIDER_DOSSIER_INCOMPLETE");
      dossier = structuredClone(value);
      state = "submitted";
      approvals = [];
      sandboxCertificate = null;
      productionRevoked = false;
      emit("provider_dossier_submitted", actor, { providerCode: dossier.providerCode });
      return snapshot();
    },
    recordSandboxCertification(certificate, actor) {
      requireActor(actor);
      if (!dossier || !["submitted", "sandbox_certified", "security_review"].includes(state))
        throw new EvidenceProviderGovernanceError("DOSSIER_NOT_SUBMITTED");
      const required = ["provider_health_healthy","upload_confirmed","upload_size_confirmed",
        "retrieval_bytes_returned","retrieval_sha256_matches","retrieval_size_matches",
        "delete_confirmed","repeat_delete_confirmed"];
      const checks = Array.isArray(certificate?.checks) ? certificate.checks : [];
      const names = new Set(checks.filter(x => x?.passed === true).map(x => x.name));
      if (certificate?.status !== "certified" || certificate?.destructiveSandboxOperations !== true ||
          !required.every(name => names.has(name)))
        throw new EvidenceProviderGovernanceError("SANDBOX_CERTIFICATION_INCOMPLETE");
      sandboxCertificate = {
        passed: true, certificateDigest: createHash("sha256").update(JSON.stringify(certificate)).digest("hex"),
        certifiedAt: now(), recordedBy: actorId(actor)
      };
      state = "sandbox_certified";
      approvals = [];
      emit("sandbox_certification_recorded", actor, { certificateDigest: sandboxCertificate.certificateDigest });
      return snapshot();
    },
    approveProduction({ decision, note = "" } = {}, actor) {
      requireActor(actor);
      if (!["sandbox_certified", "security_review"].includes(state) || !sandboxCertificate?.passed)
        throw new EvidenceProviderGovernanceError("SANDBOX_CERTIFICATION_REQUIRED");
      if (!["approve", "reject"].includes(decision)) throw new EvidenceProviderGovernanceError("INVALID_APPROVAL_DECISION");
      const id = actorId(actor);
      if (approvals.some(x => x.actorId === id))
        throw new EvidenceProviderGovernanceError("DUPLICATE_APPROVER");
      approvals = [...approvals, { actorId: id, actorRole: actor.role, decision, note: safeNote(note), at: now() }];
      emit(decision === "approve" ? "production_approval_granted" : "production_approval_rejected", actor,
        { decision, note: safeNote(note) });
      if (decision === "reject") state = "rejected";
      else {
        const approvingRoles = new Set(approvals.filter(x => x.decision === "approve").map(x => x.actorRole));
        state = approvingRoles.has("platform_security") && approvingRoles.has("platform_operations")
          ? "production_approved" : "security_review";
      }
      return snapshot();
    },
    beginCredentialRotation(nextReference, actor) {
      requireActor(actor);
      if (!["submitted", "sandbox_certified", "security_review", "production_approved"].includes(state))
        throw new EvidenceProviderGovernanceError("PROVIDER_NOT_ROTATABLE");
      if (!SECRET_REF.test(nextReference ?? "")) throw new EvidenceProviderGovernanceError("INVALID_CREDENTIAL_REFERENCE");
      if (nextReference === dossier.credentialReference) throw new EvidenceProviderGovernanceError("CREDENTIAL_REFERENCE_UNCHANGED");
      pendingCredentialReference = nextReference;
      emit("credential_rotation_started", actor, { nextCredentialReference: nextReference });
      return snapshot();
    },
    completeCredentialRotation({ confirmed = false } = {}, actor) {
      requireActor(actor);
      if (!pendingCredentialReference) throw new EvidenceProviderGovernanceError("NO_ROTATION_PENDING");
      if (confirmed !== true) throw new EvidenceProviderGovernanceError("ROTATION_CONFIRMATION_REQUIRED");
      const previous = dossier.credentialReference;
      dossier = { ...dossier, credentialReference: pendingCredentialReference };
      pendingCredentialReference = null;
      credentialVersion += 1;
      approvals = [];
      if (state === "production_approved") state = "security_review";
      emit("credential_rotation_completed", actor, {
        previousCredentialReference: previous, activeCredentialReference: dossier.credentialReference,
        credentialVersion
      });
      return snapshot();
    },
    revokeProduction(reason, actor) {
      requireActor(actor);
      const note = safeNote(reason);
      if (note.length < 8) throw new EvidenceProviderGovernanceError("REVOCATION_REASON_REQUIRED");
      productionRevoked = true;
      state = "revoked";
      approvals = [];
      emit("production_access_revoked", actor, { reason: note });
      return snapshot();
    },
    snapshot,
    auditEvents() { return events.map(event => ({ ...event, details: { ...event.details } })); }
  });
}
