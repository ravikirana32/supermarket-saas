import crypto from 'node:crypto';
import { QueryTypes } from 'sequelize';
import { sequelize } from '../db/index.js';
import { env } from '../config/env.js';
import { createRefreshToken, hashToken, signAccessToken, verifyMfaChallenge } from './tokens.js';
import { User, UserSession } from '../db/models.js';

const period = 30;
const digits = 6;
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function encryptionKey(): Buffer {
  const configured = env.MFA_ENCRYPTION_KEY;
  if (!configured) throw new Error('MFA_ENCRYPTION_KEY_NOT_CONFIGURED');
  // Accept a 64-character hex key or derive a fixed-length key from a strong secret.
  return /^[a-f0-9]{64}$/i.test(configured) ? Buffer.from(configured, 'hex') : crypto.createHash('sha256').update(configured).digest();
}
function encrypt(value: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const body = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return [iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), body.toString('base64url')].join('.');
}
function decrypt(value: string): string {
  const [iv, tag, body] = value.split('.');
  const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(body, 'base64url')), decipher.final()]).toString('utf8');
}
function base32Encode(input: Buffer): string {
  let bits = 0, value = 0, output = '';
  for (const byte of input) { value = (value << 8) | byte; bits += 8; while (bits >= 5) { output += alphabet[(value >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits) output += alphabet[(value << (5 - bits)) & 31];
  return output;
}
function base32Decode(input: string): Buffer {
  let bits = 0, value = 0; const out: number[] = [];
  for (const char of input.replace(/=+$/,'').toUpperCase()) { const index = alphabet.indexOf(char); if (index < 0) throw new Error('INVALID_MFA_SECRET'); value = (value << 5) | index; bits += 5; if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; } }
  return Buffer.from(out);
}
function totp(secret: string, counter: number): string {
  const message = Buffer.alloc(8); message.writeBigUInt64BE(BigInt(counter));
  const digest = crypto.createHmac('sha1', base32Decode(secret)).update(message).digest();
  const offset = digest[digest.length - 1] & 15;
  const binary = ((digest[offset] & 127) << 24) | ((digest[offset + 1] & 255) << 16) | ((digest[offset + 2] & 255) << 8) | (digest[offset + 3] & 255);
  return String(binary % (10 ** digits)).padStart(digits, '0');
}
function verifyTotp(secret: string, code: string, now = Date.now()): boolean {
  if (!/^\d{6}$/.test(code)) return false;
  const counter = Math.floor(now / 1000 / period);
  return [-1, 0, 1].some(offset => crypto.timingSafeEqual(Buffer.from(totp(secret, counter + offset)), Buffer.from(code)));
}
function recoveryCode(): string { return `${crypto.randomBytes(4).toString('hex')}-${crypto.randomBytes(4).toString('hex')}`.toUpperCase(); }
function hashRecovery(code: string): string { return crypto.createHash('sha256').update(code.replace(/-/g, '').toUpperCase()).digest('hex'); }

export async function beginMfaEnrollment(userId: string, accountLabel: string) {
  const existing = await sequelize.query<{ enabled_at: Date | null }>('SELECT enabled_at FROM identity.user_mfa WHERE user_id=:userId', { replacements: { userId }, type: QueryTypes.SELECT });
  if (existing[0]?.enabled_at) throw new Error('MFA_ALREADY_ENABLED');
  const secret = base32Encode(crypto.randomBytes(20));
  await sequelize.query(`INSERT INTO identity.user_mfa (user_id, secret_ciphertext, enabled_at, pending_created_at)
    VALUES (:userId, :secret, NULL, now()) ON CONFLICT (user_id) DO UPDATE SET secret_ciphertext=EXCLUDED.secret_ciphertext, enabled_at=NULL, pending_created_at=now(), updated_at=now()`,
    { replacements: { userId, secret: encrypt(secret) } });
  const issuer = 'Supermarket SaaS';
  const label = encodeURIComponent(`${issuer}:${accountLabel || userId}`);
  const uri = `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
  return { secret, otpauthUri: uri, expiresInSeconds: 600 };
}

export async function confirmMfaEnrollment(userId: string, code: string) {
  const rows = await sequelize.query<{ secret_ciphertext: string }>('SELECT secret_ciphertext FROM identity.user_mfa WHERE user_id=:userId AND enabled_at IS NULL AND pending_created_at > now() - interval \'10 minutes\'', { replacements: { userId }, type: QueryTypes.SELECT });
  if (!rows[0] || !verifyTotp(decrypt(rows[0].secret_ciphertext), code)) throw new Error('INVALID_MFA_CODE');
  const codes = Array.from({ length: 10 }, recoveryCode);
  await sequelize.transaction(async transaction => {
    await sequelize.query('UPDATE identity.user_mfa SET enabled_at=now(), pending_created_at=NULL, updated_at=now() WHERE user_id=:userId', { replacements: { userId }, transaction });
    await sequelize.query('UPDATE identity.user_sessions SET revoked_at=now(),updated_at=now() WHERE user_id=:userId AND revoked_at IS NULL', { replacements: { userId }, transaction });
    await sequelize.query('DELETE FROM identity.mfa_recovery_codes WHERE user_id=:userId', { replacements: { userId }, transaction });
    for (const codeValue of codes) await sequelize.query('INSERT INTO identity.mfa_recovery_codes (user_id, code_hash) VALUES (:userId,:hash)', { replacements: { userId, hash: hashRecovery(codeValue) }, transaction });
  });
  return { enabled: true, recoveryCodes: codes };
}

export async function verifyMfaFactor(userId: string, code: string): Promise<boolean> {
  const rows = await sequelize.query<{ secret_ciphertext: string }>('SELECT secret_ciphertext FROM identity.user_mfa WHERE user_id=:userId AND enabled_at IS NOT NULL', { replacements: { userId }, type: QueryTypes.SELECT });
  if (!rows[0]) return false;
  if (verifyTotp(decrypt(rows[0].secret_ciphertext), code)) return true;
  const hash = hashRecovery(code);
  const consumed = await sequelize.query('DELETE FROM identity.mfa_recovery_codes WHERE user_id=:userId AND code_hash=:hash RETURNING id', { replacements: { userId, hash }, type: QueryTypes.SELECT });
  return consumed.length > 0;
}

export async function disableMfa(userId: string, code: string) {
  if (!(await verifyMfaFactor(userId, code))) throw new Error('INVALID_MFA_CODE');
  await sequelize.transaction(async transaction => {
    await sequelize.query('DELETE FROM identity.mfa_recovery_codes WHERE user_id=:userId', { replacements: { userId }, transaction });
    await sequelize.query('DELETE FROM identity.user_mfa WHERE user_id=:userId', { replacements: { userId }, transaction });
    await sequelize.query('UPDATE identity.user_sessions SET revoked_at=now(),updated_at=now() WHERE user_id=:userId AND revoked_at IS NULL', { replacements: { userId }, transaction });
  });
  return { enabled: false };
}

export async function mfaStatus(userId: string) {
  const rows = await sequelize.query<{ enabled_at: Date | null; pending_created_at: Date | null }>('SELECT enabled_at,pending_created_at FROM identity.user_mfa WHERE user_id=:userId', { replacements: { userId }, type: QueryTypes.SELECT });
  const row = rows[0];
  return { enabled: Boolean(row?.enabled_at), enrollmentPending: Boolean(row?.pending_created_at && Date.now() - new Date(row.pending_created_at).getTime() < 600_000) };
}


/** Consume a short-lived login challenge exactly once, then issue a normal session. */
export async function completeMfaLogin(challengeToken: string, code: string) {
  const claims = verifyMfaChallenge(challengeToken);
  const valid = await verifyMfaFactor(claims.sub, code);
  if (!valid) throw new Error('INVALID_MFA_CODE');
  const user = await User.findByPk(claims.sub);
  if (!user || user.status !== 'active') throw new Error('INVALID_MFA_CHALLENGE');
  const consumed = await sequelize.query<{ id: string }>(
    `UPDATE identity.mfa_login_challenges SET consumed_at=now()
      WHERE id=:challengeId AND user_id=:userId AND consumed_at IS NULL AND expires_at>now()
      RETURNING id`,
    { replacements: { challengeId: claims.jti, userId: claims.sub }, type: QueryTypes.SELECT }
  );
  if (!consumed.length) throw new Error('INVALID_MFA_CHALLENGE');
  const refreshToken = createRefreshToken();
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_DAYS * 86400_000);
  const session = await sequelize.transaction(async transaction => {
    const created = await UserSession.create({ userId: user.id, refreshTokenHash: hashToken(refreshToken), expiresAt, revokedAt: null, mfaVerifiedAt: new Date() }, { transaction });
    await sequelize.query(`INSERT INTO identity.session_refresh_tokens (session_id,token_hash,expires_at) VALUES (:sessionId,:tokenHash,:expiresAt)`,
      { replacements: { sessionId: created.id, tokenHash: hashToken(refreshToken), expiresAt }, transaction });
    return created;
  });
  return { accessToken: signAccessToken(user.id, session.id, true), refreshToken, expiresAt, user: { id:user.id,email:user.email,phone:user.phone,displayName:user.displayName } };
}
