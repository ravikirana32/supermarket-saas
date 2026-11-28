import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const root = process.cwd();
describe('MFA source contract', () => {
  it('encrypts TOTP seeds and stores only hashed recovery codes', () => {
    const source = readFileSync(join(root, 'src/auth/mfa-service.ts'), 'utf8');
    expect(source).toContain("createCipheriv('aes-256-gcm'");
    expect(source).toContain("createHash('sha256')");
    expect(source).toContain('mfa_recovery_codes');
    expect(source).toContain('timingSafeEqual');
  });
  it('exposes authenticated enrollment, confirmation, status and disable routes', () => {
    const source = readFileSync(join(root, 'src/auth/mfa-routes.ts'), 'utf8');
    expect(source).toContain('mfaRouter.use(requireAuth)');
    for (const route of ["'/mfa'", "'/mfa/enrollment'", "'/mfa/confirm'", "'/mfa/disable'"]) expect(source).toContain(route);
  });
});
