import { Router } from 'express';
import { loginSchema, refreshSchema, logoutSchema } from './schemas.js';
import { login, logout, refresh, revokeAllSessions } from './service.js';
import { requireAuth } from './middleware.js';
import { User } from '../db/models.js';
import { z } from 'zod';
import { completeMfaLogin } from './mfa-service.js';
import { writeSecurityEvent } from '../platform/audit.js';

export const authRouter = Router();

authRouter.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid request' } });
  try { const data=await login(parsed.data.identifier, parsed.data.password); await writeSecurityEvent({actorUserId: data.mfaRequired ? undefined : data.user.id,eventType:data.mfaRequired?'auth.mfa.challenge.created':'auth.login.succeeded',outcome:data.mfaRequired?'challenge':'success',request:req}).catch(()=>undefined); return res.json({ data }); }
  catch { await writeSecurityEvent({eventType:'auth.login.failed',outcome:'failure',request:req}).catch(()=>undefined); return res.status(401).json({ error: { code: 'INVALID_CREDENTIALS', message: 'Invalid credentials' } }); }
});

authRouter.post('/mfa/verify-login', async (req, res, next) => {
  const parsed = z.object({ challengeToken: z.string().min(20).max(4096), code: z.string().trim().min(6).max(32) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_REQUEST' });
  try { const data=await completeMfaLogin(parsed.data.challengeToken, parsed.data.code); await writeSecurityEvent({actorUserId:data.user.id,eventType:'auth.mfa.login.succeeded',outcome:'success',request:req}).catch(()=>undefined); return res.json({ data }); }
  catch (error) {
    if (error instanceof Error && ['INVALID_MFA_CODE','INVALID_MFA_CHALLENGE'].includes(error.message)) { await writeSecurityEvent({eventType:'auth.mfa.login.failed',outcome:'failure',request:req}).catch(()=>undefined); return res.status(401).json({ error: 'INVALID_MFA_CHALLENGE' }); }
    return next(error);
  }
});

authRouter.post('/refresh', async (req, res) => {
  const parsed = refreshSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid request' } });
  try { return res.json({ data: await refresh(parsed.data.refreshToken) }); }
  catch { return res.status(401).json({ error: { code: 'INVALID_REFRESH_TOKEN', message: 'Refresh token is invalid or expired' } }); }
});
authRouter.post('/logout', async (req, res) => {
  const parsed = logoutSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid request' } });
  await logout(parsed.data.refreshToken);
  return res.status(204).send();
});
authRouter.get('/me', requireAuth, async (req, res) => {
  const user = await User.findByPk(req.auth!.userId, { attributes: ['id','email','phone','displayName','status'] });
  return res.json({ data: user });
});

authRouter.post('/sessions/revoke-all', requireAuth, async (req, res, next) => {
  try {
    const result = await revokeAllSessions(req.auth!.userId);
    return res.json({ data: result });
  } catch (error) { return next(error); }
});
