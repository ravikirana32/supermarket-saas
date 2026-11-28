import assert from "node:assert/strict";
import { createDurableEvidenceProviderGovernance } from "../src/notifications/evidence-provider-governance-p160-repository.mjs";
const calls = [];
const state = { provider: null, approvals: [], events: [] };
const db = {
  async transaction(fn) { return fn({ id: "tx" }); },
  async query(sql, opts = {}) {
    calls.push({ sql, opts });
    const r = opts.replacements ?? {};
    if (sql.includes("SELECT sequence_no")) return state.events.length ? [{ sequence_no: state.events.length, event_hash: state.events.at(-1).event_hash }] : [];
    if (sql.includes("SELECT state FROM public.evidence_provider_governance")) return state.provider ? [{ state: state.provider.state }] : [];
    if (sql.includes("SELECT state,credential_version")) return [{state:"sandbox_certified",credential_version:0,sandbox_certificate_digest:"a".repeat(64)}];
    if (sql.includes("SELECT actor_id,actor_role")) return state.approvals;
    if (sql.includes("SELECT provider_code FROM")) return state.provider ? [{ provider_code: r.providerCode }] : [];
    if (sql.includes("INSERT INTO public.evidence_provider_governance")) { state.provider={state:"submitted",credential_version:0}; return []; }
    if (sql.includes("INSERT INTO public.evidence_provider_approvals")) { state.approvals.push({actor_id:r.actorId,actor_role:r.actorRole}); return []; }
    if (sql.includes("DELETE FROM public.evidence_provider_approvals")) { state.approvals=[]; return []; }
    if (sql.includes("sandbox_certificate_digest=:certificateDigest")) { state.provider.state="sandbox_certified";state.provider.sandbox_certificate_digest=r.certificateDigest;return []; }
    if (sql.includes("UPDATE public.evidence_provider_governance SET state=:state")) { state.provider.state=r.state;return []; }
    if (sql.includes("UPDATE public.evidence_provider_governance SET state='revoked'")) { state.provider.state="revoked";return []; }
    if (sql.includes("INSERT INTO public.evidence_provider_governance_events")) { state.events.push({event_hash:r.eventHash});return []; }
    return [];
  }
};
const repo=createDurableEvidenceProviderGovernance({db,queryTypes:{SELECT:"SELECT"}});
await repo.submitDossier({providerCode:"acme_demo",dossier:{credentialReference:"secret://provider/acme"},actor:{id:"sec-01",role:"platform_security"}});
assert.equal(state.provider.state,"submitted");
await repo.recordSandboxCertification({providerCode:"acme_demo",certificateDigest:"a".repeat(64),checksPassed:true,actor:{id:"sec-01",role:"platform_security"}});
await repo.approve({providerCode:"acme_demo",decision:"approve",actor:{id:"sec-01",role:"platform_security"}});
const approved=await repo.approve({providerCode:"acme_demo",decision:"approve",actor:{id:"ops-01",role:"platform_operations"}});
assert.equal(approved.state,"production_approved");
await assert.rejects(()=>repo.approve({providerCode:"acme_demo",decision:"approve",actor:{id:"ops-02",role:"platform_operations"}}),/DUPLICATE_APPROVER/);
await repo.revoke({providerCode:"acme_demo",reason:"Provider security incident",actor:{id:"sec-01",role:"platform_security"}});
assert.ok(calls.some(x=>x.sql.includes("production_revoked=true")));
assert.ok(calls.some(x=>x.sql.includes("INSERT INTO public.evidence_provider_governance_events")));
assert.ok(calls.every(x=>x.opts.transaction || x.sql.startsWith("SELECT provider_code,state")));
assert.ok(calls.some(x=>x.sql.includes("FOR UPDATE")));
console.log("P160 durable governance repository probe: 8/8 PASS");
