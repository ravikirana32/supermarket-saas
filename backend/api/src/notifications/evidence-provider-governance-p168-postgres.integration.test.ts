import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { QueryTypes } from "sequelize";
import { createDurableEvidenceProviderGovernance } from "./evidence-provider-governance-p160-repository.mjs";

const enabled = Boolean(
  process.env.DATABASE_URL &&
  process.env.P168_EVIDENCE_PROVIDER_PG_INTEGRATION === "1" &&
  process.env.P168_EVIDENCE_PROVIDER_PG_TARGET === "disposable"
);

describe.skipIf(!enabled)("P168 evidence-provider PostgreSQL acceptance", () => {
  let sequelize: typeof import("../db/index.js").sequelize;
  let repository: ReturnType<typeof createDurableEvidenceProviderGovernance>;
  const securityActor = { id: randomUUID(), role: "platform_security" as const };
  const operationsActor = { id: randomUUID(), role: "platform_operations" as const };
  const provider = (prefix: string) => `${prefix}_${randomUUID().replaceAll("-", "").slice(0, 24)}`;

  const countFor = async (table: string, providerCode: string) => {
    const rows = await sequelize.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM public.${table} WHERE provider_code=:providerCode`,
      { replacements: { providerCode }, type: QueryTypes.SELECT }
    );
    return Number(rows[0]?.count ?? 0);
  };

  const createCertifiedProvider = async (providerCode: string, actor = securityActor) => {
    await repository.submitDossier({
      providerCode,
      dossier: { providerName: "P168 disposable integration fixture", credentialReference: "secret://integration/p168" },
      actor
    });
    await repository.recordSandboxCertification({
      providerCode,
      certificateDigest: "c".repeat(64),
      checksPassed: true,
      actor
    });
  };

  beforeAll(async () => {
    const parsed = new URL(process.env.DATABASE_URL!);
    const databaseName = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
    if (!/(?:^|[_-])(test|tests|integration|sandbox|ci)(?:$|[_-])/i.test(databaseName)) {
      throw new Error(`P168 refuses non-test database name: ${databaseName}`);
    }
    if (/(?:prod|production|live)/i.test(databaseName)) {
      throw new Error("P168 refuses production-like database names");
    }
    ({ sequelize } = await import("../db/index.js"));
    await sequelize.authenticate();
    const migrations = await sequelize.query<{ governance: string | null; approvals: string | null; events: string | null }>(
      `SELECT to_regclass('public.evidence_provider_governance')::text AS governance,
              to_regclass('public.evidence_provider_approvals')::text AS approvals,
              to_regclass('public.evidence_provider_governance_events')::text AS events`,
      { type: QueryTypes.SELECT }
    );
    expect(migrations[0]?.governance).toBeTruthy();
    expect(migrations[0]?.approvals).toBeTruthy();
    expect(migrations[0]?.events).toBeTruthy();
    repository = createDurableEvidenceProviderGovernance({ db: sequelize, queryTypes: QueryTypes });
  }, 30_000);

  afterAll(async () => { if (sequelize) await sequelize.close(); }, 30_000);

  it("rejects revocation for an unknown provider without changing governance or audit rows", async () => {
    const missingCode = provider("p168_missing");
    const before = {
      providers: await countFor("evidence_provider_governance", missingCode),
      approvals: await countFor("evidence_provider_approvals", missingCode),
      events: await countFor("evidence_provider_governance_events", missingCode)
    };
    await expect(repository.revoke({
      providerCode: missingCode,
      reason: "P168 unknown provider negative-path test",
      actor: securityActor
    })).rejects.toThrow("EVIDENCE_PROVIDER_NOT_FOUND");
    const after = {
      providers: await countFor("evidence_provider_governance", missingCode),
      approvals: await countFor("evidence_provider_approvals", missingCode),
      events: await countFor("evidence_provider_governance_events", missingCode)
    };
    expect(after).toEqual(before);
    expect(after).toEqual({ providers: 0, approvals: 0, events: 0 });
  }, 30_000);

  it("rejects duplicate actor and duplicate role, then accepts the other governance role", async () => {
    const providerCode = provider("p168_duplicates");
    await createCertifiedProvider(providerCode);
    await repository.approve({ providerCode, decision: "approve", actor: securityActor });
    await expect(repository.approve({ providerCode, decision: "approve", actor: securityActor }))
      .rejects.toThrow("DUPLICATE_APPROVER");
    await expect(repository.approve({
      providerCode,
      decision: "approve",
      actor: { id: randomUUID(), role: "platform_security" }
    })).rejects.toThrow("DUPLICATE_APPROVER");
    const accepted = await repository.approve({ providerCode, decision: "approve", actor: operationsActor });
    expect(accepted.state).toBe("production_approved");
    expect(accepted.productionEnabled).toBe(false);
    expect(await countFor("evidence_provider_approvals", providerCode)).toBe(2);
  }, 30_000);

  it("serializes concurrent distinct-role approvals and persists exactly two approvals", async () => {
    const providerCode = provider("p168_concurrent");
    await createCertifiedProvider(providerCode);
    const results = await Promise.all([
      repository.approve({ providerCode, decision: "approve", actor: { id: randomUUID(), role: "platform_security" } }),
      repository.approve({ providerCode, decision: "approve", actor: { id: randomUUID(), role: "platform_operations" } })
    ]);
    expect(results.some(result => result.state === "production_approved")).toBe(true);
    const approvals = await sequelize.query<{ actor_id: string; actor_role: string }>(
      `SELECT actor_id,actor_role FROM public.evidence_provider_approvals WHERE provider_code=:providerCode`,
      { replacements: { providerCode }, type: QueryTypes.SELECT }
    );
    expect(approvals).toHaveLength(2);
    expect(new Set(approvals.map(row => row.actor_id)).size).toBe(2);
    expect(new Set(approvals.map(row => row.actor_role)).size).toBe(2);
  }, 30_000);

  it("revokes atomically, clears approvals and preserves append-only hash-linked audit", async () => {
    const providerCode = provider("p168_revoke");
    await createCertifiedProvider(providerCode);
    await repository.approve({ providerCode, decision: "approve", actor: securityActor });
    await repository.approve({ providerCode, decision: "approve", actor: operationsActor });
    const beforeEvents = await repository.audit(providerCode);
    const result = await repository.revoke({
      providerCode,
      reason: "P168 verified revocation integration test",
      actor: securityActor
    });
    expect(result).toMatchObject({ state: "revoked", productionEnabled: false });
    expect(await countFor("evidence_provider_approvals", providerCode)).toBe(0);
    const state = await sequelize.query<{ state: string; production_revoked: boolean }>(
      `SELECT state,production_revoked FROM public.evidence_provider_governance WHERE provider_code=:providerCode`,
      { replacements: { providerCode }, type: QueryTypes.SELECT }
    );
    expect(state[0]).toMatchObject({ state: "revoked", production_revoked: true });
    const afterEvents = await repository.audit(providerCode);
    expect(afterEvents.length).toBe(beforeEvents.length + 1);
    for (let index = 1; index < afterEvents.length; index++) {
      expect(afterEvents[index].previous_hash).toBe(afterEvents[index - 1].event_hash);
    }
    await expect(sequelize.query(
      `UPDATE public.evidence_provider_governance_events SET event_type='tampered' WHERE provider_code=:providerCode`,
      { replacements: { providerCode } }
    )).rejects.toThrow(/EVIDENCE_PROVIDER_AUDIT_APPEND_ONLY/);
  }, 30_000);
});
