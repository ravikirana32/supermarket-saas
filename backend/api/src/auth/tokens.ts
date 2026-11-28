import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export interface AccessClaims { sub: string; sid: string; typ: 'access'; mfa?: boolean; }
export interface MfaChallengeClaims { sub: string; jti: string; typ: 'mfa_challenge'; }
export function signAccessToken(userId: string, sessionId: string, mfa = false): string {
  return jwt.sign({ sid: sessionId, typ: 'access', mfa }, env.JWT_ACCESS_SECRET, {
    subject: userId, expiresIn: env.ACCESS_TOKEN_TTL as jwt.SignOptions['expiresIn'], issuer: 'supermarket-saas'
  });
}
export function verifyAccessToken(token: string): AccessClaims {
  const claims = jwt.verify(token, env.JWT_ACCESS_SECRET, { issuer: 'supermarket-saas' }) as jwt.JwtPayload;
  if (!claims.sub || !claims.sid || claims.typ !== 'access') throw new Error('Invalid access token');
  return { sub: claims.sub, sid: claims.sid, typ: 'access', mfa: claims.mfa === true };
}
export function createRefreshToken(): string { return crypto.randomBytes(48).toString('base64url'); }
export function hashToken(token: string): string { return crypto.createHash('sha256').update(token).digest('hex'); }

export function signMfaChallenge(userId: string, challengeId: string): string {
  return jwt.sign({ typ: 'mfa_challenge' }, env.JWT_ACCESS_SECRET, {
    subject: userId, jwtid: challengeId, expiresIn: '5m', issuer: 'supermarket-saas'
  });
}
export function verifyMfaChallenge(token: string): MfaChallengeClaims {
  const claims = jwt.verify(token, env.JWT_ACCESS_SECRET, { issuer: 'supermarket-saas' }) as jwt.JwtPayload;
  if (!claims.sub || !claims.jti || claims.typ !== 'mfa_challenge') throw new Error('Invalid MFA challenge');
  return { sub: claims.sub, jti: claims.jti, typ: 'mfa_challenge' };
}
