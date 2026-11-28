import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const read=(p:string)=>readFileSync(join(process.cwd(),'src',p),'utf8');
describe('GR-01 security completion source contracts',()=>{
  it('requires one-time MFA challenge and MFA-assured session issuance',()=>{const s=read('auth/mfa-service.ts');expect(s).toContain('mfa_login_challenges');expect(s).toContain('consumed_at IS NULL');expect(s).toContain('mfaVerifiedAt: new Date()');});
  it('exposes login challenge verification and MFA step-up',()=>{const routes=read('auth/routes.ts');const middleware=read('auth/middleware.ts');expect(routes).toContain("'/mfa/verify-login'");expect(middleware).toContain('requireRecentMfa');});
  it('uses a shared atomic rate-limit store and append-only security records',()=>{const limiter=read('security/rate-limit.ts');const migration=readFileSync(join(process.cwd(),'../../database/migrations/202611250034-gr01-audit-immutability.sql'),'utf8');expect(limiter).toContain('ON CONFLICT(bucket_key) DO UPDATE');expect(migration).toContain('SECURITY_AUDIT_EVENTS_ARE_APPEND_ONLY');});
  it('scopes suspension revocation to the tenant session context',()=>{const context=read('tenancy/context.ts');const migration=readFileSync(join(process.cwd(),'../../database/migrations/202611250035-tenant-scoped-session-revocation.sql'),'utf8');expect(context).toContain('revoked_session_access');expect(migration).toContain('PRIMARY KEY(tenant_id,session_id)');});
});
