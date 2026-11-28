import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { writeAuditEvent } from "./audit.js";
import { withTenantTransaction } from "../tenancy/context.js";

export async function provisionTenant(input: {
  name: string; slug: string; ownerUserId: string; planCode: string; actorUserId: string;
  request?: import("express").Request;
}) {
  return sequelize.transaction(async transaction => {
    const planRows = await sequelize.query<{ id: string; code: string }>(
      "SELECT id, code FROM platform.subscription_plans WHERE code = :planCode AND is_active = true",
      { replacements: { planCode: input.planCode }, type: QueryTypes.SELECT, transaction }
    );
    if (!planRows.length) throw Object.assign(new Error("SUBSCRIPTION_PLAN_NOT_FOUND"), { statusCode: 400 });
    const tenantRows = await sequelize.query<{ id: string; slug: string; name: string }>(
      `INSERT INTO tenant.tenants (name, slug, status) VALUES (:name, :slug, 'active')
       RETURNING id, slug, name`,
      { replacements: { name: input.name, slug: input.slug }, type: QueryTypes.SELECT, transaction }
    );
    const tenant = tenantRows[0];
    // Establish transaction-local tenant scope before touching RLS-protected tables.
    await sequelize.query("SELECT set_config('app.tenant_id', :tenantId, true)", {
      replacements: { tenantId: tenant.id }, transaction
    });
    await sequelize.query(
      `INSERT INTO tenant.tenant_memberships (tenant_id, user_id, status)
       VALUES (:tenantId, :ownerUserId, 'active')`,
      { replacements: { tenantId: tenant.id, ownerUserId: input.ownerUserId }, transaction }
    );
    await sequelize.query(
      `INSERT INTO tenant.tenant_roles(tenant_id,user_id,role_id)
       SELECT :tenantId,:ownerUserId,id FROM identity.roles WHERE code='tenant-owner'
       ON CONFLICT(tenant_id,user_id,role_id) DO NOTHING`,
      { replacements: { tenantId: tenant.id, ownerUserId: input.ownerUserId }, transaction }
    );
    const orgRows = await sequelize.query<{ id: string }>(
      `INSERT INTO organization.organizations (tenant_id, name)
       VALUES (:tenantId, :name) RETURNING id`,
      { replacements: { tenantId: tenant.id, name: input.name }, type: QueryTypes.SELECT, transaction }
    );
    const now = new Date();
    const periodEnd = new Date(now);
    periodEnd.setUTCMonth(periodEnd.getUTCMonth() + 1);
    await sequelize.query(
      `INSERT INTO platform.tenant_subscriptions
        (tenant_id, plan_id, status, starts_at, current_period_start, current_period_end)
       VALUES (:tenantId, :planId, 'active', :now, :now, :periodEnd)`,
      { replacements: { tenantId: tenant.id, planId: planRows[0].id, now, periodEnd }, transaction }
    );
    await sequelize.query(
      `INSERT INTO organization.organization_members (tenant_id, organization_id, user_id, status)
       VALUES (:tenantId, :organizationId, :ownerUserId, 'active')`,
      { replacements: { tenantId: tenant.id, organizationId: orgRows[0].id, ownerUserId: input.ownerUserId }, transaction }
    );
    await sequelize.query(
      `INSERT INTO identity.audit_events (actor_user_id, event_type, entity_type, entity_id, metadata)
       VALUES (:actorUserId, 'tenant.provisioned', 'tenant', :tenantId, CAST(:metadata AS jsonb))`,
      { replacements: { actorUserId: input.actorUserId, tenantId: tenant.id,
        metadata: JSON.stringify({ slug: tenant.slug, planCode: input.planCode }) }, transaction }
    );
    return { ...tenant, organizationId: orgRows[0].id, planCode: planRows[0].code };
  });
}

export async function setTenantStatus(input: {
  tenantId: string; status: "active" | "suspended" | "closed"; actorUserId: string; request?: import("express").Request;
}) {
  const result = await sequelize.transaction(async transaction => {
    await sequelize.query("SELECT set_config('app.tenant_id', :tenantId, true)", { replacements: { tenantId: input.tenantId }, transaction });
    const previousRows = await sequelize.query<{ status: string }>(
      `SELECT status FROM tenant.tenants WHERE id=:tenantId FOR UPDATE`,
      { replacements: { tenantId: input.tenantId }, type: QueryTypes.SELECT, transaction }
    );
    const previousStatus = previousRows[0]?.status;
    const rows = await sequelize.query<{ id: string; status: string }>(
      `UPDATE tenant.tenants SET status = :status, updated_at = now()
        WHERE id = :tenantId RETURNING id, status`,
      { replacements: { tenantId: input.tenantId, status: input.status }, type: QueryTypes.SELECT, transaction }
    );
    if (!rows.length) throw Object.assign(new Error("TENANT_NOT_FOUND"), { statusCode: 404 });

    // Revoke only this tenant's access for existing sessions. A user's other
    // tenant sessions remain valid; reactivation requires a fresh login for this tenant.
    let revokedSessions = 0;
    if (input.status === "suspended" || input.status === "closed") {
      const revoked = await sequelize.query<{ session_id: string }>(
        `INSERT INTO tenant.revoked_session_access(tenant_id,session_id,user_id,reason)
         SELECT :tenantId,us.id,us.user_id,:reason
           FROM identity.user_sessions us
           JOIN tenant.tenant_memberships tm ON tm.user_id=us.user_id
          WHERE tm.tenant_id=:tenantId AND tm.status='active'
            AND us.revoked_at IS NULL AND us.expires_at>now()
         ON CONFLICT(tenant_id,session_id) DO NOTHING
         RETURNING session_id`,
        { replacements: { tenantId: input.tenantId, reason: input.status === "closed" ? "tenant_closed" : "tenant_suspended" }, type: QueryTypes.SELECT, transaction }
      );
      revokedSessions = revoked.length;
    }
    if (input.status === "active" && (previousStatus === "suspended" || previousStatus === "closed")) {
      const reactivationRevocations = await sequelize.query<{ session_id: string }>(
        `INSERT INTO tenant.revoked_session_access(tenant_id,session_id,user_id,reason)
         SELECT :tenantId,us.id,us.user_id,:reason
           FROM identity.user_sessions us
           JOIN tenant.tenant_memberships tm ON tm.user_id=us.user_id
          WHERE tm.tenant_id=:tenantId AND tm.status='active'
            AND us.revoked_at IS NULL AND us.expires_at>now()
         ON CONFLICT(tenant_id,session_id) DO NOTHING
         RETURNING session_id`,
        { replacements: { tenantId: input.tenantId, reason: previousStatus === "closed" ? "tenant_closed" : "tenant_suspended" }, type: QueryTypes.SELECT, transaction }
      );
      revokedSessions += reactivationRevocations.length;
    }
    return { ...rows[0], revokedSessions };
  });
  await writeAuditEvent({
    actorUserId: input.actorUserId, tenantId: input.tenantId,
    eventType: "tenant.status_changed", entityType: "tenant", entityId: input.tenantId,
    request: input.request, metadata: { status: input.status, revokedSessions: result.revokedSessions }
  });
  return result;
}

export async function listTenants() {
  return sequelize.query(
    `SELECT t.id, t.slug, t.name, t.status, t.created_at,
            s.status AS subscription_status, p.code AS plan_code, p.name AS plan_name
       FROM tenant.tenants t
       LEFT JOIN platform.tenant_subscriptions s ON s.tenant_id = t.id
         AND s.id = (SELECT s2.id FROM platform.tenant_subscriptions s2
                      WHERE s2.tenant_id = t.id ORDER BY s2.created_at DESC LIMIT 1)
       LEFT JOIN platform.subscription_plans p ON p.id = s.plan_id
      ORDER BY t.created_at DESC`,
    { type: QueryTypes.SELECT }
  );
}

export async function changeSubscription(input: {
  tenantId: string; planCode: string; actorUserId: string; request?: import("express").Request;
}) {
  return sequelize.transaction(async transaction => {
    const plans = await sequelize.query<{ id: string }>(
      "SELECT id FROM platform.subscription_plans WHERE code = :planCode AND is_active = true",
      { replacements: { planCode: input.planCode }, type: QueryTypes.SELECT, transaction }
    );
    if (!plans.length) throw Object.assign(new Error("SUBSCRIPTION_PLAN_NOT_FOUND"), { statusCode: 404 });
    const now = new Date(); const end = new Date(now); end.setUTCMonth(end.getUTCMonth()+1);
    await sequelize.query(
      `UPDATE platform.tenant_subscriptions SET status = 'cancelled', cancelled_at = :now, updated_at = :now
        WHERE tenant_id = :tenantId AND status IN ('trialing','active','past_due')`,
      { replacements: { tenantId: input.tenantId, now }, transaction }
    );
    const rows = await sequelize.query<{ id: string; status: string }>(
      `INSERT INTO platform.tenant_subscriptions
        (tenant_id, plan_id, status, starts_at, current_period_start, current_period_end)
       VALUES (:tenantId, :planId, 'active', :now, :now, :end)
       RETURNING id, status`,
      { replacements: { tenantId: input.tenantId, planId: plans[0].id, now, end }, type: QueryTypes.SELECT, transaction }
    );
    await sequelize.query(
      `INSERT INTO platform.audit_events (actor_user_id, tenant_id, event_type, entity_type, entity_id, metadata)
       VALUES (:actorUserId, :tenantId, 'subscription.plan_changed', 'tenant_subscription', :subscriptionId, CAST(:metadata AS jsonb))`,
      { replacements: { actorUserId: input.actorUserId, tenantId: input.tenantId,
        subscriptionId: rows[0].id, metadata: JSON.stringify({ planCode: input.planCode }) }, transaction }
    );
    return rows[0];
  });
}

export async function createOrganization(input: {
  tenantId: string; name: string; legalName?: string | null; actorUserId: string; request?: import("express").Request;
}) {
  const rows = await withTenantTransaction(input.tenantId, transaction =>
    sequelize.query<{ id: string; name: string }>(
      `INSERT INTO organization.organizations (tenant_id, name, legal_name)
       VALUES (:tenantId, :name, :legalName) RETURNING id, name`,
      { replacements: { tenantId: input.tenantId, name: input.name, legalName: input.legalName ?? null }, type: QueryTypes.SELECT, transaction }
    )
  );
  await writeAuditEvent({ actorUserId: input.actorUserId, tenantId: input.tenantId,
    eventType: "organization.created", entityType: "organization", entityId: rows[0].id,
    request: input.request, metadata: { name: input.name } });
  return rows[0];
}

export async function updateOrganization(input: {
  tenantId: string; organizationId: string; name: string; legalName?: string | null;
  actorUserId: string; request?: import("express").Request;
}) {
  const rows = await withTenantTransaction(input.tenantId, transaction =>
    sequelize.query<{ id: string; name: string }>(
      `UPDATE organization.organizations SET name = :name, legal_name = :legalName, updated_at = now()
        WHERE id = :organizationId AND tenant_id = :tenantId RETURNING id, name`,
      { replacements: { ...input, legalName: input.legalName ?? null }, type: QueryTypes.SELECT, transaction }
    )
  );
  if (!rows.length) throw Object.assign(new Error("ORGANIZATION_NOT_FOUND"), { statusCode: 404 });
  await writeAuditEvent({ actorUserId: input.actorUserId, tenantId: input.tenantId,
    eventType: "organization.updated", entityType: "organization", entityId: input.organizationId,
    request: input.request, metadata: { name: input.name } });
  return rows[0];
}
