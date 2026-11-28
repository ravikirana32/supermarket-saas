import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from './middleware.js';
import { beginMfaEnrollment, confirmMfaEnrollment, disableMfa, mfaStatus } from './mfa-service.js';
import { User } from '../db/models.js';
import { writeSecurityEvent } from '../platform/audit.js';

export const mfaRouter = Router();
mfaRouter.use(requireAuth);
const codeSchema = z.object({ code: z.string().trim().min(6).max(32) });
mfaRouter.get('/mfa', async (req, res, next) => { try { return res.json({ data: await mfaStatus(req.auth!.userId) }); } catch (e) { return next(e); } });
mfaRouter.post('/mfa/enrollment', async (req, res, next) => {
  try {
    const user = await User.findByPk(req.auth!.userId, { attributes: ['id','email','phone'] });
    const label = user?.email ?? user?.phone ?? req.auth!.userId;
    const data=await beginMfaEnrollment(req.auth!.userId, label); await writeSecurityEvent({actorUserId:req.auth!.userId,eventType:'auth.mfa.enrollment.started',outcome:'challenge',request:req}).catch(()=>undefined); return res.status(201).json({ data });
  } catch (e) { if (e instanceof Error && e.message === 'MFA_ALREADY_ENABLED') return res.status(409).json({ error: 'MFA_ALREADY_ENABLED' }); return next(e); }
});
mfaRouter.post('/mfa/confirm', async (req, res, next) => {
  const parsed = codeSchema.safeParse(req.body); if (!parsed.success) return res.status(400).json({ error: 'INVALID_REQUEST' });
  try { const data=await confirmMfaEnrollment(req.auth!.userId, parsed.data.code); await writeSecurityEvent({actorUserId:req.auth!.userId,eventType:'auth.mfa.enabled',outcome:'success',request:req}).catch(()=>undefined); return res.json({ data }); }
  catch (e) { if (e instanceof Error && e.message === 'INVALID_MFA_CODE') return res.status(400).json({ error: 'INVALID_MFA_CODE' }); return next(e); }
});
mfaRouter.post('/mfa/disable', async (req, res, next) => {
  const parsed = codeSchema.safeParse(req.body); if (!parsed.success) return res.status(400).json({ error: 'INVALID_REQUEST' });
  try { const data=await disableMfa(req.auth!.userId, parsed.data.code); await writeSecurityEvent({actorUserId:req.auth!.userId,eventType:'auth.mfa.disabled',outcome:'success',request:req}).catch(()=>undefined); return res.json({ data }); }
  catch (e) { if (e instanceof Error && e.message === 'INVALID_MFA_CODE') return res.status(400).json({ error: 'INVALID_MFA_CODE' }); return next(e); }
});
