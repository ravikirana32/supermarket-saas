import type { Request, Response, NextFunction } from 'express';

/**
 * P02 permission guard contract.
 * P03 adds tenant/store membership resolution and database-backed permission loading.
 * Until then, callers must inject verified permission codes from a trusted server-side
 * authorization context; never accept permission lists from request bodies or headers.
 */
export function requirePermission(permissionCode: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const permissions = (req as Request & { permissionCodes?: string[] }).permissionCodes ?? [];
    if (!permissions.includes(permissionCode)) {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Insufficient permission' } });
    }
    next();
  };
}
