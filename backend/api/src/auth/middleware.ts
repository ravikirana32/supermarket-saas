import type { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from './tokens.js';
import { UserSession, User } from '../db/models.js';

declare global {
  namespace Express { interface Request { auth?: { userId: string; sessionId: string; mfaVerifiedAt: Date | null }; } }
}
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const header = req.header('authorization');
    if (!header?.startsWith('Bearer ')) return res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Authentication required' } });
    const claims = verifyAccessToken(header.slice(7));
    const session = await UserSession.findOne({ where: { id: claims.sid, userId: claims.sub, revokedAt: null } });
    const user = await User.findByPk(claims.sub);
    if (!session || session.expiresAt <= new Date() || !user || user.status !== 'active') {
      return res.status(401).json({ error: { code: 'SESSION_INVALID', message: 'Session is invalid or expired' } });
    }
    req.auth = { userId: user.id, sessionId: session.id, mfaVerifiedAt: claims.mfa === true ? session.mfaVerifiedAt : null };
    next();
  } catch {
    return res.status(401).json({ error: { code: 'INVALID_TOKEN', message: 'Authentication token is invalid' } });
  }
}


export function requireRecentMfa(req: Request, res: Response, next: NextFunction) {
  if (!req.auth?.userId) return res.status(401).json({ error: "UNAUTHENTICATED" });
  if (!req.auth.mfaVerifiedAt || Date.now() - new Date(req.auth.mfaVerifiedAt).getTime() > 10 * 60_000) return res.status(403).json({ error: "MFA_STEP_UP_REQUIRED" });
  return next();
}
