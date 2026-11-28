import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextFunction, Request, Response } from "express";

const mocks = vi.hoisted(() => ({
  verifyAccessToken: vi.fn(),
  sessionFindOne: vi.fn(),
  userFindByPk: vi.fn(),
  sequelizeQuery: vi.fn()
}));

vi.mock("../auth/tokens.js", () => ({ verifyAccessToken: mocks.verifyAccessToken }));
vi.mock("../db/models.js", () => ({
  UserSession: { findOne: mocks.sessionFindOne },
  User: { findByPk: mocks.userFindByPk }
}));
vi.mock("../db/index.js", () => ({ sequelize: { query: mocks.sequelizeQuery } }));

import { requireAuth, requireRecentMfa } from "../auth/middleware.js";
import { requirePlatformPermission } from "./authorization.js";

function responseHarness() {
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) { this.statusCode = code; return this; },
    json(body: unknown) { this.body = body; return this; }
  };
  return res;
}
function requestHarness(overrides: Record<string, unknown> = {}) {
  return {
    header: vi.fn((name: string) => name.toLowerCase() === "authorization" ? "Bearer valid-token" : undefined),
    auth: undefined as Request["auth"],
    ...overrides
  } as unknown as Request;
}
const next = vi.fn() as unknown as NextFunction;

describe("P169 authenticated platform governance middleware", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.verifyAccessToken.mockReturnValue({ sub: "user-1", sid: "session-1", typ: "access", mfa: true });
    mocks.sessionFindOne.mockResolvedValue({ id: "session-1", userId: "user-1", revokedAt: null, expiresAt: new Date(Date.now() + 60_000), mfaVerifiedAt: new Date() });
    mocks.userFindByPk.mockResolvedValue({ id: "user-1", status: "active" });
    mocks.sequelizeQuery.mockResolvedValue([{ allowed: true }]);
  });

  it("rejects requests without a bearer token", async () => {
    const req = requestHarness({ header: vi.fn(() => undefined) });
    const res = responseHarness();
    await requireAuth(req, res as unknown as Response, next);
    expect(res.statusCode).toBe(401);
    expect(res.body).toMatchObject({ error: { code: "UNAUTHENTICATED" } });
    expect(mocks.verifyAccessToken).not.toHaveBeenCalled();
  });

  it("rejects revoked or expired sessions and inactive users", async () => {
    mocks.sessionFindOne.mockResolvedValueOnce(null);
    const revokedReq = requestHarness();
    const revokedRes = responseHarness();
    await requireAuth(revokedReq, revokedRes as unknown as Response, next);
    expect(revokedRes.statusCode).toBe(401);
    mocks.sessionFindOne.mockResolvedValueOnce({ id: "session-1", userId: "user-1", revokedAt: null, expiresAt: new Date(Date.now() - 1), mfaVerifiedAt: null });
    const expiredReq = requestHarness();
    const expiredRes = responseHarness();
    await requireAuth(expiredReq, expiredRes as unknown as Response, next);
    expect(expiredRes.statusCode).toBe(401);
    mocks.sessionFindOne.mockResolvedValueOnce({ id: "session-1", userId: "user-1", revokedAt: null, expiresAt: new Date(Date.now() + 60_000), mfaVerifiedAt: null });
    mocks.userFindByPk.mockResolvedValueOnce({ id: "user-1", status: "disabled" });
    const inactiveReq = requestHarness();
    const inactiveRes = responseHarness();
    await requireAuth(inactiveReq, inactiveRes as unknown as Response, next);
    expect(inactiveRes.statusCode).toBe(401);
  });

  it("does not treat a token MFA claim as recent MFA without a session timestamp", async () => {
    const req = requestHarness({ auth: { userId: "user-1", sessionId: "session-1", mfaVerifiedAt: null } });
    const res = responseHarness();
    requireRecentMfa(req, res as unknown as Response, next);
    expect(res.statusCode).toBe(403);
    expect(res.body).toBe("MFA_STEP_UP_REQUIRED");
  });

  it("rejects stale MFA and accepts a session MFA timestamp within ten minutes", () => {
    const staleReq = requestHarness({ auth: { userId: "user-1", sessionId: "session-1", mfaVerifiedAt: new Date(Date.now() - 10 * 60_000 - 1) } });
    const staleRes = responseHarness();
    requireRecentMfa(staleReq, staleRes as unknown as Response, next);
    expect(staleRes.statusCode).toBe(403);
    const recentReq = requestHarness({ auth: { userId: "user-1", sessionId: "session-1", mfaVerifiedAt: new Date(Date.now() - 9 * 60_000) } });
    const recentRes = responseHarness();
    requireRecentMfa(recentReq, recentRes as unknown as Response, next);
    expect(next).toHaveBeenCalled();
  });

  it("uses persisted permission lookup and denies missing permission", async () => {
    const req = requestHarness({ auth: { userId: "user-1", sessionId: "session-1", mfaVerifiedAt: new Date() } });
    const denied = responseHarness();
    mocks.sequelizeQuery.mockResolvedValueOnce([{ allowed: false }]);
    await requirePlatformPermission("platform.evidence_provider.governance.approve")(req, denied as unknown as Response, next);
    expect(denied.statusCode).toBe(403);
    expect(denied.body).toMatchObject({ error: "PLATFORM_PERMISSION_DENIED" });
    expect(mocks.sequelizeQuery).toHaveBeenCalledWith(
      expect.stringContaining("JOIN identity.role_permissions"),
      expect.objectContaining({ replacements: { userId: "user-1", permissionCode: "platform.evidence_provider.governance.approve" } })
    );
  });

  it("does not authorize from client-supplied role claims", async () => {
    const req = requestHarness({ auth: { userId: "user-1", sessionId: "session-1", mfaVerifiedAt: new Date() }, user: { role: "platform_security" } });
    const denied = responseHarness();
    mocks.sequelizeQuery.mockResolvedValueOnce([{ allowed: false }]);
    await requirePlatformPermission("platform.evidence_provider.governance.manage")(req, denied as unknown as Response, next);
    expect(denied.statusCode).toBe(403);
    expect(mocks.sequelizeQuery).toHaveBeenCalled();
  });
});
