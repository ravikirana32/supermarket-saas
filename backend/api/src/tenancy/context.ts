import type { Request, Response, NextFunction } from "express";
import { QueryTypes, Transaction } from "sequelize";
import { sequelize } from "../db/index.js";

export interface AuthContext { userId: string; sessionId: string; mfaVerifiedAt: Date | null; }
export interface TenantContext { tenantId: string; tenantSlug: string; organizationId: string | null; }
declare global {
  namespace Express {
    interface Request { auth?: AuthContext; tenant?: TenantContext; }
  }
}

/**
 * The tenant selector is only a selector. Authorization is established by a
 * database membership lookup for the authenticated principal.
 */
export async function resolveTenantContext(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.auth?.userId) return res.status(401).json({ error: "UNAUTHENTICATED" });
    const selector = String(req.header("x-tenant-slug") ?? req.params.tenantSlug ?? "").trim();
    if (!selector) return res.status(400).json({ error: "TENANT_CONTEXT_REQUIRED" });

    const tenantRows = await sequelize.query<{ id: string; slug: string }>(
      `SELECT id,slug FROM tenant.tenants WHERE slug=:selector AND status='active' LIMIT 1`,
      { replacements: { selector }, type: QueryTypes.SELECT }
    );
    if (!tenantRows.length) return res.status(403).json({ error: "TENANT_ACCESS_DENIED" });
    const tenantId = tenantRows[0].id;
    const rows = await withTenantTransaction(tenantId, transaction => sequelize.query<{
      tenant_id: string; slug: string; organization_id: string | null;
    }>(
      `SELECT t.id AS tenant_id, t.slug, om.organization_id
         FROM tenant.tenants t
         JOIN tenant.tenant_memberships tm ON tm.tenant_id = t.id
         LEFT JOIN organization.organizations o ON o.tenant_id = t.id
         LEFT JOIN organization.organization_members om
           ON om.organization_id = o.id AND om.user_id = tm.user_id AND om.status = 'active'
        WHERE t.id = :tenantId AND tm.user_id = :userId
          AND t.status = 'active' AND tm.status = 'active'
          AND NOT EXISTS (SELECT 1 FROM tenant.revoked_session_access rsa WHERE rsa.tenant_id=t.id AND rsa.session_id=:sessionId)
        ORDER BY o.created_at ASC LIMIT 1`,
      { replacements: { tenantId, userId: req.auth!.userId, sessionId: req.auth!.sessionId }, type: QueryTypes.SELECT, transaction }
    ));
    if (!rows.length) return res.status(403).json({ error: "TENANT_ACCESS_DENIED" });
    req.tenant = { tenantId: rows[0].tenant_id, tenantSlug: rows[0].slug, organizationId: rows[0].organization_id };
    return next();
  } catch (error) { return next(error); }
}

export async function withTenantTransaction<T>(
  tenantId: string, work: (transaction: Transaction) => Promise<T>
): Promise<T> {
  return sequelize.transaction(async transaction => {
    await sequelize.query("SELECT set_config('app.tenant_id', :tenantId, true)", {
      replacements: { tenantId }, transaction
    });
    return work(transaction);
  });
}
