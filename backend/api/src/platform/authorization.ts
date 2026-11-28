import type { Request, Response, NextFunction } from "express";
import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";

/** Persisted platform role check; never trust client headers or JWT role claims. */
export function requirePlatformPermission(permissionCode: string) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.auth?.userId) return res.status(401).json({ error: "UNAUTHENTICATED" });
      const rows = await sequelize.query<{ allowed: boolean }>(
        `SELECT EXISTS (
           SELECT 1
             FROM platform.platform_roles pr
             JOIN identity.roles r ON r.id = pr.role_id
             JOIN identity.role_permissions rp ON rp.role_id = r.id
             JOIN identity.permissions p ON p.id = rp.permission_id
            WHERE pr.user_id = :userId AND p.code = :permissionCode
         ) AS allowed`,
        { replacements: { userId: req.auth.userId, permissionCode }, type: QueryTypes.SELECT }
      );
      if (!rows[0]?.allowed) return res.status(403).json({ error: "PLATFORM_PERMISSION_DENIED", permissionCode });
      return next();
    } catch (error) { return next(error); }
  };
}
