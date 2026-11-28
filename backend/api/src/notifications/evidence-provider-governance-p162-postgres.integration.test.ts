import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { QueryTypes } from "sequelize";
import { createDurableEvidenceProviderGovernance } from "./evidence-provider-governance-p160-repository.mjs";

const enabled = Boolean(process.env.DATABASE_URL && process.env.P162_EVIDENCE_PROVIDER_PG_INTEGRATION === "1");
describe.skipIf(!enabled)("P162 evidence-provider PostgreSQL runtime integration", () => {
  let sequelize: typeof import("../db/index.js").sequelize;
  let providerCode = "";
  const securityActor = { id: randomUUID(), role: "platform_security" as const };
  const operationsActor = { id: randomUUID(), role: "platform_operations" as const };
  let repository: ReturnType<typeof createDurableEvidenceProviderGovernance>;

  beforeAll(async () => {
    ({ sequelize } = await import("../db/index.js"));
    await sequelize.authenticate();
    const migrationState = await sequelize.query<{ governance: string | null; rotations: string | null }>(
      `SELECT to_regclass('public.evidence_provider_governance')::text AS governance,
              to_regclass('public.evidence_provider_credential_rotations')::text AS rotations`,
      { type: QueryTypes.SELECT }
    );
    expect(migrationState[0]?.governance, "Apply P160 governance migration first").toBeTruthy();
    expect(migrationState[0]?.rotations, "Apply P161 credential rotation migration first").toBeTruthy();
    providerCode = `p162_${randomUUID().replaceAll("-", "").slice(0,24)}`;
    repository = createDurableEvidenceProviderGovernance({ db: sequelize, queryTypes: QueryTypes });
  }, 30_000);

  afterAll(async () => { if (sequelize) await sequelize.close(); }, 30_000);

  it("persists dossier and sandbox certification and serializes dual-control approvals", async () => {
    await repository.submitDossier({
      providerCode,
      dossier: { providerName: "P162 integration fixture", credentialReference: "secret://integration/p162" },
      actor: securityActor
    });
    await repository.recordSandboxCertification({
      providerCode, certificateDigest: "a".repeat(64), checksPassed: true, actor: securityActor
    });
    const decisions = await Promise.all([
      repository.approve({ providerCode, decision: "approve", actor: securityActor }),
      repository.approve({ providerCode, decision: "approve", actor: operationsActor })
    ]);
    expect(decisions.map(x => x.state)).toContain("production_approved");
    const approvals = await sequelize.query<any>(
      `SELECT actor_id,actor_role,decision FROM public.evidence_provider_approvals WHERE provider_code=:providerCode`,
      { replacements: { providerCode }, type: QueryTypes.SELECT }
    );
    expect(approvals).toHaveLength(2);
    expect(new Set(approvals.map(x => x.actor_id)).size).toBe(2);
    expect(new Set(approvals.map(x => x.actor_role)).size).toBe(2);
    const state = await sequelize.query<any>(
      `SELECT state,production_revoked FROM public.evidence_provider_governance WHERE provider_code=:providerCode`,
      { replacements: { providerCode }, type: QueryTypes.SELECT }
    );
    expect(state[0]).toMatchObject({ state: "production_approved", production_revoked: false });
  }, 30_000);

  it("rejects same-role concurrent approvals and preserves an ordered hash-linked audit", async () => {
    const secondProvider = `${providerCode.slice(0,34)}x`;
    await repository.submitDossier({
      providerCode: secondProvider,
      dossier: { providerName: "P162 concurrency fixture", credentialReference: "secret://integration/p162-second" },
      actor: securityActor
    });
    await repository.recordSandboxCertification({
      providerCode: secondProvider, certificateDigest: "b".repeat(64), checksPassed: true, actor: securityActor
    });
    const results = await Promise.allSettled([
      repository.approve({ providerCode: secondProvider, decision: "approve", actor: securityActor }),
      repository.approve({ providerCode: secondProvider, decision: "approve", actor: { id: randomUUID(), role: "platform_security" } })
    ]);
    expect(results.filter(x => x.status === "fulfilled")).toHaveLength(1);
    expect(results.filter(x => x.status === "rejected")).toHaveLength(1);
    const events = await repository.audit(providerCode);
    expect(events.length).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < events.length; i++) expect(events[i].previous_hash).toBe(events[i-1].event_hash);
    await expect(sequelize.query(
      `UPDATE public.evidence_provider_governance_events SET event_type='tampered' WHERE provider_code=:providerCode`,
      { replacements: { providerCode } }
    )).rejects.toThrow(/EVIDENCE_PROVIDER_AUDIT_APPEND_ONLY/);
  }, 30_000);
});
