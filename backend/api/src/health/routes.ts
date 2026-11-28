import express, { type Router } from "express";
export interface HealthDependencies { checkDatabase: () => Promise<void>; }
export function createHealthRouter(dependencies: HealthDependencies): Router {
  const router = express.Router();
  router.get("/health/live", (_request, response) => response.status(200).json({ status: "ok" }));
  router.get("/health/ready", async (_request, response) => {
    try {
      await dependencies.checkDatabase();
      return response.status(200).json({ status: "ready", dependencies: { database: "ok" } });
    } catch {
      return response.status(503).json({ status: "not_ready", dependencies: { database: "unavailable" } });
    }
  });
  return router;
}
