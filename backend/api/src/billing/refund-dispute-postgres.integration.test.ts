import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID, createHash } from "node:crypto";
import { QueryTypes } from "sequelize";

const tenantA = process.env.REFUND_TEST_TENANT_A ?? "";
const tenantB = process.env.REFUND_TEST_TENANT_B ?? "";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const integrationReady = Boolean(process.env.DATABASE_URL && tenantA && tenantB);
const fingerprint = (value: string) => createHash("sha256").update(value).digest("hex");

describe.skipIf(!integrationReady)("GR-07 refund/dispute PostgreSQL integration", () => {
  let sequelize: typeof import("../db/index.js").sequelize;
  let withTenantTransaction: typeof import("../tenancy/context.js").withTenantTransaction;
  let actorId = "";
  let disputeA = "";
  let disputeB = "";
  let submissionA = "";
  let submissionB = "";
  let eventA = "";
  let eventB = "";

  const insertDispute = async (tenantId: string, suffix: string) => withTenantTransaction(tenantId, async transaction => {
    const rows = await sequelize.query<{ id: string }>(
      `INSERT INTO billing.refund_disputes
        (tenant_id,provider_code,provider_dispute_id,amount_minor,currency_code,reason_code,
         created_by,operator_note,request_fingerprint)
       VALUES(:tenantId,'integration-test',:providerDisputeId,1250,'INR','integration_test',
         :actorId,'P81 isolated PostgreSQL integration fixture',:fingerprint)
       RETURNING id`,
      { replacements: { tenantId, providerDisputeId: `p81-${suffix}-${randomUUID()}`, actorId,
        fingerprint: fingerprint(`dispute:${suffix}:${randomUUID()}`) }, type: QueryTypes.SELECT, transaction }
    );
    return rows[0].id;
  });

  const insertSubmission = async (tenantId: string, disputeId: string, suffix: string, evidenceFingerprint = fingerprint(`evidence:${suffix}:${randomUUID()}`)) =>
    withTenantTransaction(tenantId, async transaction => {
      const rows = await sequelize.query<{ id: string }>(
        `INSERT INTO billing.refund_dispute_evidence_submissions
          (tenant_id,dispute_id,provider_code,provider_dispute_id,evidence_fingerprint,
           request_fingerprint,status,attempt_count,created_by,operator_note)
         SELECT :tenantId,:disputeId,d.provider_code,d.provider_dispute_id,:evidenceFingerprint,
           :requestFingerprint,'outcome_unknown',1,:actorId,'P81 evidence submission fixture'
         FROM billing.refund_disputes d WHERE d.tenant_id=:tenantId AND d.id=:disputeId
         RETURNING id`,
        { replacements: { tenantId, disputeId, evidenceFingerprint,
          requestFingerprint: fingerprint(`request:${suffix}:${randomUUID()}`), actorId },
          type: QueryTypes.SELECT, transaction }
      );
      if (!rows.length) throw new Error("P81_DISPUTE_FIXTURE_NOT_VISIBLE");
      return rows[0].id;
    });

  const insertEvent = async (tenantId: string, submissionId: string, suffix: string) =>
    withTenantTransaction(tenantId, async transaction => {
      const rows = await sequelize.query<{ id: string }>(
        `INSERT INTO billing.refund_dispute_evidence_submission_events
          (tenant_id,submission_id,actor_id,event_type,note)
         VALUES(:tenantId,:submissionId,:actorId,'outcome_unknown',:note) RETURNING id`,
        { replacements: { tenantId, submissionId, actorId, note: `P81 ${suffix} event` },
          type: QueryTypes.SELECT, transaction }
      );
      return rows[0].id;
    });

  beforeAll(async () => {
    expect(tenantA, "REFUND_TEST_TENANT_A must be a UUID").toMatch(uuidPattern);
    expect(tenantB, "REFUND_TEST_TENANT_B must be a UUID").toMatch(uuidPattern);
    expect(tenantA, "Use two distinct tenant UUIDs").not.toBe(tenantB);
    ({ sequelize } = await import("../db/index.js"));
    ({ withTenantTransaction } = await import("../tenancy/context.js"));
    await sequelize.authenticate();

    const roleRows = await sequelize.query<{ rolsuper: boolean; rolbypassrls: boolean }>(
      `SELECT r.rolsuper,r.rolbypassrls FROM pg_roles r WHERE r.rolname=current_user`,
      { type: QueryTypes.SELECT }
    );
    expect(roleRows[0]?.rolsuper, "Integration DATABASE_URL must not use a superuser").toBe(false);
    expect(roleRows[0]?.rolbypassrls, "Integration DATABASE_URL must not use BYPASSRLS").toBe(false);

    const tableRows = await sequelize.query<{ name: string | null }>(
      `SELECT to_regclass('billing.refund_dispute_evidence_submissions')::text AS name`,
      { type: QueryTypes.SELECT }
    );
    expect(tableRows[0]?.name, "Apply GR-07 migrations through P70 before running P81").toBeTruthy();

    actorId = randomUUID();
    await sequelize.query(
      `INSERT INTO identity.users(id,email,password_hash,display_name)
       VALUES(:id,:email,'p81-integration-fixture','P81 integration fixture')`,
      { replacements: { id: actorId, email: `p81-${actorId}@integration.invalid` } }
    );
    disputeA = await insertDispute(tenantA, "tenant-a");
    disputeB = await insertDispute(tenantB, "tenant-b");
    submissionA = await insertSubmission(tenantA, disputeA, "tenant-a");
    submissionB = await insertSubmission(tenantB, disputeB, "tenant-b");
    eventA = await insertEvent(tenantA, submissionA, "tenant-a");
    eventB = await insertEvent(tenantB, submissionB, "tenant-b");
  }, 30_000);

  afterAll(async () => {
    // The test database is disposable. Append-only event rows intentionally remain
    // immutable; `docker compose ... down` discards the entire fixture database.
    if (sequelize) await sequelize.close();
  }, 30_000);

  it("requires forced tenant RLS on every refund/dispute evidence lifecycle table", async () => {
    const tables = ["refund_retry_jobs", "refund_retry_dispatch_events", "refund_disputes",
      "refund_dispute_events", "refund_dispute_evidence_files",
      "refund_dispute_evidence_submissions", "refund_dispute_evidence_submission_events"];
    const rows = await withTenantTransaction(tenantA, transaction => sequelize.query<any>(
      `SELECT c.relname,c.relrowsecurity,c.relforcerowsecurity,
        EXISTS(SELECT 1 FROM pg_policies p WHERE p.schemaname='billing' AND p.tablename=c.relname
          AND p.qual ILIKE '%app.tenant_id%' AND p.with_check ILIKE '%app.tenant_id%') AS tenant_policy
       FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
       WHERE n.nspname='billing' AND c.relname IN (:tables) AND c.relkind IN ('r','p')`,
      { replacements: { tables }, type: QueryTypes.SELECT, transaction }
    ));
    expect(rows).toHaveLength(tables.length);
    for (const row of rows) {
      expect(row.relrowsecurity, `${row.relname}: RLS enabled`).toBe(true);
      expect(row.relforcerowsecurity, `${row.relname}: RLS forced`).toBe(true);
      expect(row.tenant_policy, `${row.relname}: tenant USING/WITH CHECK`).toBe(true);
    }
  });

  it("hides another tenant's dispute submission and event history", async () => {
    const rows = await withTenantTransaction(tenantA, async transaction => {
      const submissions = await sequelize.query<any>(
        `SELECT id FROM billing.refund_dispute_evidence_submissions WHERE id=:id`,
        { replacements: { id: submissionB }, type: QueryTypes.SELECT, transaction }
      );
      const events = await sequelize.query<any>(
        `SELECT id FROM billing.refund_dispute_evidence_submission_events WHERE id=:id`,
        { replacements: { id: eventB }, type: QueryTypes.SELECT, transaction }
      );
      return { submissions, events };
    });
    expect(rows.submissions).toHaveLength(0);
    expect(rows.events).toHaveLength(0);
  });

  it("rejects cross-tenant inserts and cross-tenant dispute references", async () => {
    await expect(withTenantTransaction(tenantA, transaction => sequelize.query(
      `INSERT INTO billing.refund_dispute_evidence_submissions
        (tenant_id,dispute_id,provider_code,provider_dispute_id,evidence_fingerprint,
         request_fingerprint,status,attempt_count,created_by,operator_note)
       VALUES(:tenantB,:disputeB,'integration-test','foreign-tenant-dispute',:evidence,:request,
         'outcome_unknown',1,:actorId,'cross-tenant RLS test')`,
      { replacements: { tenantB, disputeB, evidence: fingerprint(randomUUID()),
        request: fingerprint(randomUUID()), actorId }, transaction }
    ))).rejects.toThrow(/row-level security|policy/i);

    await expect(withTenantTransaction(tenantA, transaction => sequelize.query(
      `INSERT INTO billing.refund_dispute_evidence_submissions
        (tenant_id,dispute_id,provider_code,provider_dispute_id,evidence_fingerprint,
         request_fingerprint,status,attempt_count,created_by,operator_note)
       VALUES(:tenantA,:disputeB,'integration-test','foreign-dispute',:evidence,:request,
         'outcome_unknown',1,:actorId,'cross-tenant composite FK test')`,
      { replacements: { tenantA, disputeB, evidence: fingerprint(randomUUID()),
        request: fingerprint(randomUUID()), actorId }, transaction }
    ))).rejects.toThrow(/foreign key|violates foreign key/i);
  });

  it("keeps evidence submission events append-only", async () => {
    await expect(withTenantTransaction(tenantA, transaction => sequelize.query(
      `UPDATE billing.refund_dispute_evidence_submission_events SET note='tampered'
       WHERE tenant_id=:tenantId AND id=:eventId`,
      { replacements: { tenantId: tenantA, eventId: eventA }, transaction }
    ))).rejects.toThrow(/append.only/i);
    await expect(withTenantTransaction(tenantA, transaction => sequelize.query(
      `DELETE FROM billing.refund_dispute_evidence_submission_events
       WHERE tenant_id=:tenantId AND id=:eventId`,
      { replacements: { tenantId: tenantA, eventId: eventA }, transaction }
    ))).rejects.toThrow(/append.only/i);
  });

  it("rolls back submission and event writes atomically", async () => {
    const evidenceFingerprint = fingerprint(`rollback:${randomUUID()}`);
    let rolledBackSubmissionId = "";
    await expect(withTenantTransaction(tenantA, async transaction => {
      const rows = await sequelize.query<{ id: string }>(
        `INSERT INTO billing.refund_dispute_evidence_submissions
          (tenant_id,dispute_id,provider_code,provider_dispute_id,evidence_fingerprint,
           request_fingerprint,status,attempt_count,created_by,operator_note)
         SELECT :tenantId,:disputeId,d.provider_code,d.provider_dispute_id,:evidence,:request,
           'outcome_unknown',1,:actorId,'rollback test'
         FROM billing.refund_disputes d WHERE d.tenant_id=:tenantId AND d.id=:disputeId RETURNING id`,
        { replacements: { tenantId: tenantA, disputeId: disputeA, evidence: evidenceFingerprint,
          request: fingerprint(randomUUID()), actorId }, type: QueryTypes.SELECT, transaction }
      );
      rolledBackSubmissionId = rows[0].id;
      await sequelize.query(
        `INSERT INTO billing.refund_dispute_evidence_submission_events
          (tenant_id,submission_id,actor_id,event_type,note)
         VALUES(:tenantId,:submissionId,:actorId,'submission_started','rollback event')`,
        { replacements: { tenantId: tenantA, submissionId: rolledBackSubmissionId, actorId }, transaction }
      );
      throw new Error("P81_FORCE_ROLLBACK");
    })).rejects.toThrow("P81_FORCE_ROLLBACK");
    const persisted = await withTenantTransaction(tenantA, transaction => sequelize.query<any>(
      `SELECT (SELECT count(*) FROM billing.refund_dispute_evidence_submissions WHERE id=:id)::int AS submissions,
        (SELECT count(*) FROM billing.refund_dispute_evidence_submission_events WHERE submission_id=:id)::int AS events`,
      { replacements: { id: rolledBackSubmissionId }, type: QueryTypes.SELECT, transaction }
    ));
    expect(persisted[0]).toMatchObject({ submissions: 0, events: 0 });
  });

  it("serializes concurrent same-fingerprint submissions with one durable row", async () => {
    const sharedFingerprint = fingerprint(`concurrent:${randomUUID()}`);
    const insertOnce = () => withTenantTransaction(tenantA, transaction => sequelize.query<any>(
      `INSERT INTO billing.refund_dispute_evidence_submissions
        (tenant_id,dispute_id,provider_code,provider_dispute_id,evidence_fingerprint,
         request_fingerprint,status,attempt_count,created_by,operator_note)
       SELECT :tenantId,:disputeId,d.provider_code,d.provider_dispute_id,:evidence,:request,
         'outcome_unknown',1,:actorId,'concurrency integration test'
       FROM billing.refund_disputes d WHERE d.tenant_id=:tenantId AND d.id=:disputeId
       ON CONFLICT(tenant_id,dispute_id,evidence_fingerprint) DO NOTHING RETURNING id`,
      { replacements: { tenantId: tenantA, disputeId: disputeA, evidence: sharedFingerprint,
        request: fingerprint(randomUUID()), actorId }, type: QueryTypes.SELECT, transaction }
    ));
    const results = await Promise.all([insertOnce(), insertOnce()]);
    expect(results.reduce((count, rows) => count + rows.length, 0)).toBe(1);
    const persisted = await withTenantTransaction(tenantA, transaction => sequelize.query<any>(
      `SELECT count(*)::int AS count FROM billing.refund_dispute_evidence_submissions
       WHERE tenant_id=:tenantId AND dispute_id=:disputeId AND evidence_fingerprint=:fingerprint`,
      { replacements: { tenantId: tenantA, disputeId: disputeA, fingerprint: sharedFingerprint },
        type: QueryTypes.SELECT, transaction }
    ));
    expect(persisted[0].count).toBe(1);
  });

  it("enforces the persisted evidence submission attempt ceiling", async () => {
    await expect(withTenantTransaction(tenantA, transaction => sequelize.query(
      `UPDATE billing.refund_dispute_evidence_submissions SET attempt_count=11
       WHERE tenant_id=:tenantId AND id=:submissionId`,
      { replacements: { tenantId: tenantA, submissionId: submissionA }, transaction }
    ))).rejects.toThrow(/check constraint/i);
  });
});
