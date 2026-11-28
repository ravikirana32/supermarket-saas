import { Router } from "express";
import { z } from "zod";
import { QueryTypes } from "sequelize";
import { requireAuth, requireRecentMfa } from "../auth/middleware.js";
import { requirePlatformPermission } from "./authorization.js";
import { sequelize } from "../db/index.js";
import { createAuditIntegrityP207Repository } from "./audit-integrity-p207-repository.mjs";

const repository = createAuditIntegrityP207Repository({ db: sequelize as any, queryTypes: { SELECT: QueryTypes.SELECT } });
export const auditIntegrityP207Router = Router();
auditIntegrityP207Router.use(requireAuth);

const tenantQuery = z.object({ tenantId: z.string().uuid(), limit: z.coerce.number().int().min(1).max(100).default(25) });

auditIntegrityP207Router.get(
  "/platform/evidence/audit-integrity",
  requirePlatformPermission("platform.evidence_audit.integrity.read"),
  async (req, res, next) => {
    const parsed = tenantQuery.safeParse(req.query);
    if (!parsed.success) return res.status(400).json({ error: "VALIDATION_ERROR" });
    try {
      const data = await repository.listIntegrityRuns(parsed.data);
      return res.json({ data });
    } catch (error) { return next(error); }
  }
);

auditIntegrityP207Router.get(
  "/platform/evidence/audit-outbox",
  requirePlatformPermission("platform.evidence_audit.outbox.read"),
  async (req, res, next) => {
    const parsed = z.object({ tenantId: z.string().uuid() }).safeParse(req.query);
    if (!parsed.success) return res.status(400).json({ error: "VALIDATION_ERROR" });
    try {
      const data = await repository.getOutboxSummary(parsed.data);
      return res.json({ data });
    } catch (error) { return next(error); }
  }
);

auditIntegrityP207Router.get(
  "/platform/evidence/audit-outbox/dead-letters",
  requirePlatformPermission("platform.evidence_audit.outbox.read"),
  async (req, res, next) => {
    const parsed = tenantQuery.safeParse(req.query);
    if (!parsed.success) return res.status(400).json({ error: "VALIDATION_ERROR" });
    try {
      const data = await repository.listDeadLetters(parsed.data);
      return res.json({ data });
    } catch (error) { return next(error); }
  }
);

auditIntegrityP207Router.post(
  "/platform/evidence/audit-outbox/:outboxId/requeue",
  requireRecentMfa,
  requirePlatformPermission("platform.evidence_audit.outbox.requeue"),
  async (req, res, next) => {
    const parsed = z.object({ tenantId: z.string().uuid(), commandId: z.string().uuid(), reason: z.string().trim().min(8).max(500) }).safeParse(req.body);
    if (!parsed.success || !z.string().uuid().safeParse(req.params.outboxId).success) return res.status(400).json({ error: "VALIDATION_ERROR" });
    try {
      const data = await repository.requeueDeadLetter({ ...parsed.data, outboxId: req.params.outboxId, actorId: req.auth!.userId });
      return res.json({ data });
    } catch (error) { return next(error); }
  }
);