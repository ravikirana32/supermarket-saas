import type { Request } from "express";
import { sequelize } from "../db/index.js";

export async function writeAuditEvent(input: {
  actorUserId?: string | null; tenantId?: string | null; eventType: string;
  entityType?: string | null; entityId?: string | null; request?: Request;
  metadata?: Record<string, unknown>;
}) {
  await sequelize.query(
    `INSERT INTO platform.audit_events
      (actor_user_id, tenant_id, event_type, entity_type, entity_id, request_id, ip_address, metadata)
     VALUES (:actorUserId, :tenantId, :eventType, :entityType, :entityId, :requestId, :ipAddress, CAST(:metadata AS jsonb))`,
    { replacements: {
      actorUserId: input.actorUserId ?? null, tenantId: input.tenantId ?? null,
      eventType: input.eventType, entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      requestId: input.request?.header("x-request-id") ?? null,
      ipAddress: input.request?.ip ?? null,
      metadata: JSON.stringify(input.metadata ?? {})
    } }
  );
}


export async function writeSecurityEvent(input: {
  actorUserId?: string | null; tenantId?: string | null; eventType: string;
  outcome: "success" | "failure" | "blocked" | "challenge"; request?: Request;
  metadata?: Record<string, unknown>;
}) {
  await sequelize.query(
    `INSERT INTO platform.security_events(actor_user_id,tenant_id,event_type,outcome,request_id,ip_address,user_agent,metadata)
     VALUES(:actorUserId,:tenantId,:eventType,:outcome,:requestId,:ipAddress,:userAgent,CAST(:metadata AS jsonb))`,
    { replacements: { actorUserId: input.actorUserId ?? null, tenantId: input.tenantId ?? null,
      eventType: input.eventType, outcome: input.outcome,
      requestId: input.request?.header("x-request-id") ?? null,
      ipAddress: input.request?.ip ?? null, userAgent: input.request?.header("user-agent") ?? null,
      metadata: JSON.stringify(input.metadata ?? {}) } }
  );
}
