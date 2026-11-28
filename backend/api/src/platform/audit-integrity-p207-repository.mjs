import { randomUUID } from "node:crypto";
import { sha256 } from "../../../../scripts/p205-durable-audit-recovery-lib.mjs";

const cleanLimit = value => Math.max(1, Math.min(100, Number.isInteger(Number(value)) ? Number(value) : 25));
const safeString = (value, max = 500) => String(value ?? "").trim().slice(0, max);

export function createAuditIntegrityP207Repository({ db, queryTypes = {} } = {}) {
  if (!db?.transaction || !db?.query) throw new Error("AUDIT_OPERATIONS_DATABASE_REQUIRED");
  const select = queryTypes.SELECT ?? "SELECT";

  async function tenantQuery(tenantId, callback) {
    if (!tenantId) throw new Error("AUDIT_TENANT_REQUIRED");
    return db.transaction(async transaction => {
      await db.query("SELECT set_config('app.tenant_id',:tenantId,true)", { replacements: { tenantId }, transaction });
      return callback(transaction);
    });
  }

  return Object.freeze({
    async listIntegrityRuns({ tenantId, limit = 25 } = {}) {
      return tenantQuery(tenantId, async transaction => db.query(
        `SELECT r.id,r.status,r.started_at AS "startedAt",r.completed_at AS "completedAt",
                r.checked_sequence AS "checkedSequence",r.observed_event_count AS "observedEventCount",
                r.discrepancy_count AS "discrepancyCount",r.verifier_version AS "verifierVersion",
                d.reason_code AS "latestDiscrepancy"
           FROM identity.evidence_audit_integrity_runs r
           LEFT JOIN LATERAL (
             SELECT reason_code FROM identity.evidence_audit_integrity_discrepancies
              WHERE tenant_id=r.tenant_id AND run_id=r.id ORDER BY detected_at DESC LIMIT 1
           ) d ON TRUE
          WHERE r.tenant_id=:tenantId ORDER BY r.started_at DESC LIMIT :limit`,
        { replacements: { tenantId, limit: cleanLimit(limit) }, type: select, transaction }
      ));
    },

    async getOutboxSummary({ tenantId } = {}) {
      return tenantQuery(tenantId, async transaction => {
        const rows = await db.query(
          `SELECT count(*)::int AS total,
             count(*) FILTER(WHERE status='pending')::int AS pending,
             count(*) FILTER(WHERE status='processing')::int AS processing,
             count(*) FILTER(WHERE status='delivered')::int AS delivered,
             count(*) FILTER(WHERE status='failed')::int AS failed,
             count(*) FILTER(WHERE status='dead_letter')::int AS "deadLetter",
             count(*) FILTER(WHERE status='processing' AND lease_expires_at<=now())::int AS "expiredLeases",
             count(*) FILTER(WHERE status='pending' AND created_at<now()-interval '15 minutes')::int AS "pendingOver15Minutes",
             max(EXTRACT(EPOCH FROM (now()-created_at))*1000) FILTER(WHERE status='pending')::bigint AS "oldestPendingAgeMs"
           FROM identity.evidence_audit_delivery_outbox WHERE tenant_id=:tenantId`,
          { replacements: { tenantId }, type: select, transaction }
        );
        return rows[0] ?? { total:0,pending:0,processing:0,delivered:0,failed:0,deadLetter:0,expiredLeases:0,pendingOver15Minutes:0,oldestPendingAgeMs:null };
      });
    },

    async listDeadLetters({ tenantId, limit = 25 } = {}) {
      return tenantQuery(tenantId, transaction => db.query(
        `SELECT id,event_id AS "eventId",attempts,max_attempts AS "maxAttempts",
                last_error_code AS "lastErrorCode",created_at AS "createdAt",
                dead_lettered_at AS "deadLetteredAt",operator_requeue_count AS "operatorRequeueCount"
           FROM identity.evidence_audit_delivery_outbox
          WHERE tenant_id=:tenantId AND status='dead_letter'
          ORDER BY dead_lettered_at DESC NULLS LAST,created_at DESC LIMIT :limit`,
        { replacements: { tenantId, limit: cleanLimit(limit) }, type: select, transaction }
      ));
    },

    async requeueDeadLetter({ tenantId, outboxId, actorId, commandId, reason } = {}) {
      const safeReason = safeString(reason, 500);
      if (!tenantId || !outboxId || !actorId || !commandId || safeReason.length < 8) throw new Error("AUDIT_OUTBOX_REQUEUE_INPUT_INVALID");
      return db.transaction(async transaction => {
        await db.query("SELECT set_config('app.tenant_id',:tenantId,true)", { replacements: { tenantId }, transaction });
        const prior = await db.query(
          `SELECT result FROM identity.evidence_audit_outbox_operations WHERE tenant_id=:tenantId AND command_id=:commandId`,
          { replacements: { tenantId, commandId }, type: select, transaction }
        );
        if (prior[0]) return { ...prior[0].result, replayed: true };

        const rows = await db.query(
          `SELECT id,tenant_id,event_id,status,attempts,max_attempts,operator_requeue_count
             FROM identity.evidence_audit_delivery_outbox
            WHERE id=:outboxId AND tenant_id=:tenantId FOR UPDATE`,
          { replacements: { outboxId, tenantId }, type: select, transaction }
        );
        const row = rows[0];
        const replayAfterLock = await db.query(
          `SELECT result FROM identity.evidence_audit_outbox_operations WHERE tenant_id=:tenantId AND command_id=:commandId`,
          { replacements: { tenantId, commandId }, type: select, transaction }
        );
        if (replayAfterLock[0]) return { ...replayAfterLock[0].result, replayed: true };
        if (!row) throw Object.assign(new Error("AUDIT_OUTBOX_NOT_FOUND"), { statusCode: 404 });
        if (row.status !== "dead_letter") throw Object.assign(new Error("AUDIT_OUTBOX_NOT_DEAD_LETTER"), { statusCode: 409 });
        if (Number(row.operator_requeue_count ?? 0) >= 3) throw Object.assign(new Error("AUDIT_OUTBOX_REQUEUE_LIMIT_REACHED"), { statusCode: 409 });

        await db.query(
          `INSERT INTO identity.evidence_audit_heads(tenant_id,next_sequence,last_hash)
           VALUES(:tenantId,1,'GENESIS') ON CONFLICT(tenant_id) DO NOTHING`,
          { replacements: { tenantId }, transaction }
        );
        const heads = await db.query(
          `SELECT next_sequence,last_hash FROM identity.evidence_audit_heads WHERE tenant_id=:tenantId FOR UPDATE`,
          { replacements: { tenantId }, type: select, transaction }
        );
        const head = heads[0];
        if (!head) throw new Error("AUDIT_HEAD_LOCK_FAILED");
        const event = {
          eventId: randomUUID(), tenantId, actorId: String(actorId),
          action: "AUDIT_OUTBOX_DEAD_LETTER_REQUEUED", resourceType: "audit_outbox",
          resourceId: String(outboxId), occurredAt: new Date().toISOString(),
          outcome: "SUCCESS", requestId: String(commandId), correlationId: null,
          details: { previousAttempts: Number(row.attempts), requeueCount: Number(row.operator_requeue_count ?? 0) + 1, reason: safeReason }
        };
        const sequence = Number(head.next_sequence);
        const previousHash = String(head.last_hash).trim();
        const eventHash = sha256({ sequence, previousHash, event });
        await db.query(
          `INSERT INTO identity.evidence_audit_events
           (tenant_id,event_id,sequence,previous_hash,event_hash,actor_id,action,resource_type,resource_id,occurred_at,outcome,request_id,correlation_id,details)
           VALUES(:tenantId,:eventId,:sequence,:previousHash,:eventHash,:actorId,:action,:resourceType,:resourceId,:occurredAt,:outcome,:requestId,:correlationId,CAST(:details AS jsonb))`,
          { replacements: { ...event, sequence, previousHash, eventHash, details: JSON.stringify(event.details) }, transaction }
        );
        await db.query(
          `UPDATE identity.evidence_audit_heads SET next_sequence=:nextSequence,last_hash=:eventHash,updated_at=now()
            WHERE tenant_id=:tenantId`,
          { replacements: { tenantId, nextSequence: sequence + 1, eventHash }, transaction }
        );

        const updated = await db.query(
          `UPDATE identity.evidence_audit_delivery_outbox
              SET status='pending',attempts=0,available_at=now(),lease_owner=NULL,lease_expires_at=NULL,
                  last_error_code=NULL,dead_lettered_at=NULL,operator_requeue_count=operator_requeue_count+1,
                  last_operator_actor_id=:actorId,last_operator_reason=:reason,
                  last_operator_command_id=:commandId,last_operator_action_at=now(),updated_at=now()
            WHERE id=:outboxId AND tenant_id=:tenantId AND status='dead_letter'
            RETURNING id,status,attempts,max_attempts,operator_requeue_count`,
          { replacements: { tenantId, outboxId, actorId, reason: safeReason, commandId }, type: select, transaction }
        );
        if (!updated[0]) throw Object.assign(new Error("AUDIT_OUTBOX_REQUEUE_RACE"), { statusCode: 409 });
        await db.query(
          `INSERT INTO identity.evidence_audit_delivery_outbox(tenant_id,event_id)
           VALUES(:tenantId,:eventId) ON CONFLICT(tenant_id,event_id) DO NOTHING`,
          { replacements: { tenantId, eventId: event.eventId }, transaction }
        );
        const result = { outbox: updated[0], auditEventId: event.eventId, commandId, replayed: false };
        await db.query(
          `INSERT INTO identity.evidence_audit_outbox_operations
           (tenant_id,outbox_id,command_id,actor_id,action,reason,previous_attempts,result)
           VALUES(:tenantId,:outboxId,:commandId,:actorId,'REQUEUED',:reason,:previousAttempts,CAST(:result AS jsonb))`,
          { replacements: { tenantId, outboxId, commandId, actorId, reason: safeReason, previousAttempts: Number(row.attempts), result: JSON.stringify(result) }, transaction }
        );
        return result;
      });
    }
  });
}