import type { Request, Response, NextFunction } from "express";
import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";

export function requireStorePermission(permissionCode: string) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.auth?.userId || !req.tenant?.tenantId || !req.store?.id) {
        return res.status(401).json({ error: "STORE_AUTH_CONTEXT_REQUIRED" });
      }
      const rows = await withTenantTransaction(req.tenant.tenantId, transaction =>
        sequelize.query<{ allowed: boolean }>(
          `SELECT EXISTS (
             SELECT 1
               FROM store.store_roles sr
               JOIN identity.roles r ON r.id = sr.role_id
               JOIN identity.role_permissions rp ON rp.role_id = r.id
               JOIN identity.permissions p ON p.id = rp.permission_id
              WHERE sr.tenant_id = :tenantId AND sr.store_id = :storeId
                AND sr.user_id = :userId AND p.code = :permissionCode
           ) AS allowed`,
          { replacements: {
            tenantId: req.tenant!.tenantId, storeId: req.store!.id,
            userId: req.auth!.userId, permissionCode
          }, type: QueryTypes.SELECT, transaction }
        )
      );
      if (!rows[0]?.allowed) return res.status(403).json({ error: "STORE_PERMISSION_DENIED", permissionCode });
      return next();
    } catch (error) { return next(error); }
  };
}
