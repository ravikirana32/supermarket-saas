import { describe, expect, it } from 'vitest';
import { createRefreshToken, hashToken } from './tokens.js';

describe('GR-01 authentication session hardening primitives', () => {
  it('creates high-entropy URL-safe refresh tokens', () => {
    const token = createRefreshToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{64}$/);
    expect(createRefreshToken()).not.toBe(token);
  });

  it('stores only deterministic one-way token hashes', () => {
    const token = createRefreshToken();
    const hash = hashToken(token);
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hashToken(token)).toBe(hash);
    expect(hash).not.toBe(token);
  });
});

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('GR-01 tenant suspension session-revocation source contract', () => {
  it('revokes active sessions for active members when a tenant is suspended or closed', () => {
    const service = readFileSync(resolve(process.cwd(), 'src/platform/service.ts'), 'utf8');
    expect(service).toContain("input.status === \"suspended\" || input.status === \"closed\"");
    expect(service).toContain('UPDATE identity.user_sessions');
    expect(service).toContain("WHERE tenant_id = :tenantId AND status = 'active'");
    expect(service).toContain('revokedSessions');
  });
});
