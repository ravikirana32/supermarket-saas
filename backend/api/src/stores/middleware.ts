import type { Request, Response, NextFunction } from "express";
import { resolveStoreAccess } from "./service.js";

declare global {
  namespace Express { interface Request { store?: { id: string; code: string; name: string }; } }
}

/** Requires resolveTenantContext to have run first. */
export async function resolveStoreContext(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.auth?.userId || !req.tenant?.tenantId) return res.status(401).json({ error: "TENANT_AUTH_REQUIRED" });
    const storeId = String(req.params.storeId ?? req.header("x-store-id") ?? "").trim();
    if (!storeId) return res.status(400).json({ error: "STORE_CONTEXT_REQUIRED" });
    const store = await resolveStoreAccess(req.tenant.tenantId, storeId, req.auth.userId);
    if (!store) return res.status(403).json({ error: "STORE_ACCESS_DENIED" });
    req.store = store;
    return next();
  } catch (error) { return next(error); }
}
