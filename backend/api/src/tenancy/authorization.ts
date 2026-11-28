import type { Request, Response, NextFunction } from "express";
import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "./context.js";

/** Resolve permissions from persisted tenant-role assignments; never trust client claims. */
export function requireTenantPermission(permissionCode: string) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.auth?.userId || !req.tenant?.tenantId) return res.status(401).json({ error: "TENANT_AUTH_REQUIRED" });
      const rows = await withTenantTransaction(req.tenant.tenantId, transaction =>
        sequelize.query<{ allowed: boolean }>(
          `SELECT EXISTS (
             SELECT 1
               FROM tenant.tenant_roles tr
               JOIN identity.roles r ON r.id = tr.role_id
               JOIN identity.role_permissions rp ON rp.role_id = r.id
               JOIN identity.permissions p ON p.id = rp.permission_id
              WHERE tr.tenant_id = :tenantId AND tr.user_id = :userId
                AND p.code = :permissionCode
           ) AS allowed`,
          { replacements: { tenantId: req.tenant!.tenantId, userId: req.auth!.userId, permissionCode }, type: QueryTypes.SELECT, transaction }
        )
      );
      if (!rows[0]?.allowed) return res.status(403).json({ error: "PERMISSION_DENIED", permissionCode });
      return next();
    } catch (error) { return next(error); }
  };
}
