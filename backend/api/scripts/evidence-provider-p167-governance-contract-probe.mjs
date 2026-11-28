import assert from "node:assert/strict";
import { createDurableEvidenceProviderGovernance } from "../src/notifications/evidence-provider-governance-p160-repository.mjs";

const makeDb = ({ exists = true } = {}) => {
  const state = {
    exists,
    provider: { state: "sandbox_certified", credential_version: 1, sandbox_certificate_digest: "a".repeat(64), production_revoked: false },
    approvals: [],
    events: [],
    calls: []
  };
  const db = {
    async transaction(callback) { return callback({ id: Symbol("tx") }); },
    async query(sql, options = {}) {
      const q = sql.replace(/\s+/g, " ").trim();
      state.calls.push({ sql: q, replacements: options.replacements ?? {} });
      if (q.startsWith("SELECT provider_code FROM public.evidence_provider_governance")) {
        return state.exists ? [{ provider_code: options.replacements.providerCode }] : [];
      }
      if (q.startsWith("SELECT state,credential_version,sandbox_certificate_digest")) {
        return state.exists ? [{ ...state.provider }] : [];
      }
      if (q.startsWith("SELECT actor_id,actor_role FROM public.evidence_provider_approvals")) {
        return state.approvals.filter(a => a.provider_code === options.replacements.providerCode &&
          a.credential_version === options.replacements.credentialVersion).map(({ actor_id, actor_role, decision }) => ({ actor_id, actor_role, decision }));
      }
      if (q.startsWith("SELECT sequence_no, event_hash")) {
        const events = state.events.filter(e => e.providerCode === options.replacements.providerCode);
        const last = events.at(-1);
        return last ? [{ sequence_no: last.sequenceNo, event_hash: last.eventHash }] : [];
      }
      if (q.startsWith("UPDATE public.evidence_provider_governance SET state='revoked'")) {
        state.provider.state = "revoked";
        state.provider.production_revoked = true;
        return [];
      }
      if (q.startsWith("DELETE FROM public.evidence_provider_approvals")) {
        state.approvals = state.approvals.filter(a => a.provider_code !== options.replacements.providerCode);
        return [];
      }
      if (q.startsWith("INSERT INTO public.evidence_provider_approvals")) {
        const r = options.replacements;
        state.approvals.push({ provider_code: r.providerCode, actor_id: r.actorId, actor_role: r.actorRole, decision: r.decision, credential_version: r.credentialVersion });
        return [];
      }
      if (q.startsWith("UPDATE public.evidence_provider_governance SET state=:state")) {
        state.provider.state = options.replacements.state;
        return [];
      }
      if (q.startsWith("INSERT INTO public.evidence_provider_governance_events")) {
        const r = options.replacements;
        state.events.push({ providerCode: r.providerCode, sequenceNo: r.sequenceNo, eventHash: r.eventHash, eventType: r.eventType });
        return [];
      }
      throw new Error(`Unexpected SQL in contract adapter: ${q}`);
    }
  };
  return { db, state };
};

const actorSecurity = { id: "user-security-1", role: "platform_security" };
const actorOperations = { id: "user-operations-2", role: "platform_operations" };
const checks = [];
const check = (name, fn) => checks.push(Promise.resolve().then(fn).then(() => {
  console.log(`PASS ${name}`);
}));
const rejectedWith = async (promise, code) => {
  await assert.rejects(promise, error => error?.message === code);
};

await check("unknown provider revoke rejects with stable not-found code", async () => {
  const { db, state } = makeDb({ exists: false });
  const service = createDurableEvidenceProviderGovernance({ db, queryTypes: { SELECT: "SELECT" } });
  await rejectedWith(service.revoke({ providerCode: "missing_provider", reason: "Requested security revocation", actor: actorSecurity }), "EVIDENCE_PROVIDER_NOT_FOUND");
  assert.equal(state.calls.filter(c => /^(UPDATE|DELETE|INSERT)/.test(c.sql)).length, 0);
  assert.equal(state.events.length, 0);
});
await check("unknown provider revoke performs no governance mutation or audit append", async () => {
  const { db, state } = makeDb({ exists: false });
  const service = createDurableEvidenceProviderGovernance({ db, queryTypes: { SELECT: "SELECT" } });
  await rejectedWith(service.revoke({ providerCode: "missing_provider", reason: "Unknown provider cleanup request", actor: actorSecurity }), "EVIDENCE_PROVIDER_NOT_FOUND");
  assert.equal(state.provider.state, "sandbox_certified");
  assert.equal(state.approvals.length, 0);
});
await check("revoke locks provider row before checking existence", async () => {
  const { db, state } = makeDb();
  const service = createDurableEvidenceProviderGovernance({ db, queryTypes: { SELECT: "SELECT" } });
  await service.revoke({ providerCode: "sample_provider", reason: "Security requested revocation", actor: actorSecurity });
  assert.match(state.calls[0].sql, /FOR UPDATE$/);
});
await check("existing provider revoke persists revoked and production_revoked flags", async () => {
  const { db, state } = makeDb();
  const service = createDurableEvidenceProviderGovernance({ db, queryTypes: { SELECT: "SELECT" } });
  const result = await service.revoke({ providerCode: "sample_provider", reason: "Security requested revocation", actor: actorSecurity });
  assert.equal(result.state, "revoked");
  assert.equal(result.productionEnabled, false);
  assert.equal(state.provider.production_revoked, true);
});
await check("revoke clears existing approvals", async () => {
  const { db, state } = makeDb();
  state.approvals.push({ provider_code: "sample_provider", actor_id: "old", actor_role: "platform_operations", credential_version: 1 });
  const service = createDurableEvidenceProviderGovernance({ db, queryTypes: { SELECT: "SELECT" } });
  await service.revoke({ providerCode: "sample_provider", reason: "Security requested revocation", actor: actorSecurity });
  assert.equal(state.approvals.length, 0);
});
await check("revoke appends an audit event in the same transaction", async () => {
  const { db, state } = makeDb();
  const service = createDurableEvidenceProviderGovernance({ db, queryTypes: { SELECT: "SELECT" } });
  await service.revoke({ providerCode: "sample_provider", reason: "Security requested revocation", actor: actorSecurity });
  assert.equal(state.events.length, 1);
  assert.equal(state.events[0].eventType, "production_access_revoked");
});
await check("first security approval moves provider to security review only", async () => {
  const { db, state } = makeDb();
  const service = createDurableEvidenceProviderGovernance({ db, queryTypes: { SELECT: "SELECT" } });
  const result = await service.approve({ providerCode: "sample_provider", decision: "approve", actor: actorSecurity });
  assert.equal(result.state, "security_review");
  assert.equal(result.productionEnabled, false);
  assert.equal(state.approvals.length, 1);
});
await check("second distinct operations-role approval records approved governance state only", async () => {
  const { db, state } = makeDb();
  const service = createDurableEvidenceProviderGovernance({ db, queryTypes: { SELECT: "SELECT" } });
  await service.approve({ providerCode: "sample_provider", decision: "approve", actor: actorSecurity });
  const result = await service.approve({ providerCode: "sample_provider", decision: "approve", actor: actorOperations });
  assert.equal(result.state, "production_approved");
  assert.equal(result.productionEnabled, false);
  assert.equal(state.approvals.length, 2);
});
await check("same actor cannot supply second approval", async () => {
  const { db } = makeDb();
  const service = createDurableEvidenceProviderGovernance({ db, queryTypes: { SELECT: "SELECT" } });
  await service.approve({ providerCode: "sample_provider", decision: "approve", actor: actorSecurity });
  await rejectedWith(service.approve({ providerCode: "sample_provider", decision: "approve", actor: actorSecurity }), "DUPLICATE_APPROVER");
});
await check("same role cannot supply second approval even with another actor", async () => {
  const { db } = makeDb();
  const service = createDurableEvidenceProviderGovernance({ db, queryTypes: { SELECT: "SELECT" } });
  await service.approve({ providerCode: "sample_provider", decision: "approve", actor: actorSecurity });
  await rejectedWith(service.approve({ providerCode: "sample_provider", decision: "approve", actor: { id: "user-security-2", role: "platform_security" } }), "DUPLICATE_APPROVER");
});
await check("approval requires sandbox certification", async () => {
  const { db } = makeDb();
  const original = db.query;
  db.query = async (sql, options) => {
    if (sql.includes("SELECT state,credential_version,sandbox_certificate_digest")) return [{ state: "submitted", credential_version: 1, sandbox_certificate_digest: null }];
    return original(sql, options);
  };
  const service = createDurableEvidenceProviderGovernance({ db, queryTypes: { SELECT: "SELECT" } });
  await rejectedWith(service.approve({ providerCode: "sample_provider", decision: "approve", actor: actorSecurity }), "SANDBOX_CERTIFICATION_REQUIRED");
});
await check("unauthorized actor role is rejected before database work", async () => {
  const { db, state } = makeDb();
  const service = createDurableEvidenceProviderGovernance({ db, queryTypes: { SELECT: "SELECT" } });
  await assert.rejects(service.revoke({ providerCode: "sample_provider", reason: "Security requested revocation", actor: { id: "x", role: "tenant_admin" } }), /AUTHORIZED_PLATFORM_ACTOR_REQUIRED/);
  assert.equal(state.calls.length, 0);
});
await check("revoke validates minimum reason length", async () => {
  const { db, state } = makeDb();
  const service = createDurableEvidenceProviderGovernance({ db, queryTypes: { SELECT: "SELECT" } });
  await assert.rejects(service.revoke({ providerCode: "sample_provider", reason: "bad", actor: actorSecurity }), /REVOCATION_REASON_REQUIRED/);
  assert.equal(state.calls.length, 0);
});
await check("approval actor and role are persisted independently", async () => {
  const { db, state } = makeDb();
  const service = createDurableEvidenceProviderGovernance({ db, queryTypes: { SELECT: "SELECT" } });
  await service.approve({ providerCode: "sample_provider", decision: "approve", actor: actorSecurity });
  const row = state.approvals[0];
  assert.equal(row.actor_id, actorSecurity.id);
  assert.equal(row.actor_role, actorSecurity.role);
});
await check("approval event audit is appended after first approval", async () => {
  const { db, state } = makeDb();
  const service = createDurableEvidenceProviderGovernance({ db, queryTypes: { SELECT: "SELECT" } });
  await service.approve({ providerCode: "sample_provider", decision: "approve", actor: actorSecurity });
  assert.equal(state.events[0].eventType, "production_approval_granted");
});
await check("event hash chain advances from previous sequence", async () => {
  const { db, state } = makeDb();
  const service = createDurableEvidenceProviderGovernance({ db, queryTypes: { SELECT: "SELECT" } });
  await service.revoke({ providerCode: "sample_provider", reason: "Security requested revocation", actor: actorSecurity });
  await service.revoke({ providerCode: "sample_provider", reason: "Second revocation event", actor: actorOperations });
  assert.equal(state.events.length, 2);
  assert.equal(state.events[1].sequenceNo, 2);
});
await check("repository revoke missing-provider guard is explicit in source", async () => {
  const source = await (await import("node:fs/promises")).readFile(new URL("../src/notifications/evidence-provider-governance-p160-repository.mjs", import.meta.url), "utf8");
  assert.match(source, /if\s*\(!providerRows\.length\)\s*throw new Error\("EVIDENCE_PROVIDER_NOT_FOUND"\)/);
});
await Promise.all(checks);
console.log(`P167 governance negative-path and dual-control contract: ${checks.length}/${checks.length} PASS`);
