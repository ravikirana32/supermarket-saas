import { afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createHealthRouter } from "./routes.js";
const servers: Server[] = [];
async function withServer(checkDatabase: () => Promise<void>, run: (baseUrl: string) => Promise<void>) {
  const app = express(); app.use(createHealthRouter({ checkDatabase }));
  const server = createServer(app); servers.push(server);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address() as AddressInfo;
  try { await run(`http://127.0.0.1:${address.port}`); }
  finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    servers.splice(servers.indexOf(server), 1);
  }
}
afterEach(async () => { for (const server of [...servers]) await new Promise<void>(resolve => server.close(() => resolve())); servers.length = 0; });
describe("health endpoints", () => {
  it("keeps liveness independent of PostgreSQL", async () => {
    const check = vi.fn(async () => { throw new Error("database offline"); });
    await withServer(check, async base => { const r = await fetch(`${base}/health/live`); expect(r.status).toBe(200); expect(await r.json()).toEqual({ status: "ok" }); expect(check).not.toHaveBeenCalled(); });
  });
  it("reports ready when PostgreSQL is healthy", async () => {
    const check = vi.fn(async () => undefined);
    await withServer(check, async base => { const r = await fetch(`${base}/health/ready`); expect(r.status).toBe(200); expect(await r.json()).toEqual({ status: "ready", dependencies: { database: "ok" } }); expect(check).toHaveBeenCalledOnce(); });
  });
  it("returns sanitized 503 when PostgreSQL is unavailable", async () => {
    const check = vi.fn(async () => { throw new Error("secret connection string"); });
    await withServer(check, async base => { const r = await fetch(`${base}/health/ready`); expect(r.status).toBe(503); const body = await r.json(); expect(body).toEqual({ status: "not_ready", dependencies: { database: "unavailable" } }); expect(JSON.stringify(body)).not.toContain("secret connection string"); });
  });
});
