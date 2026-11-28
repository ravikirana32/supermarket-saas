import bcrypt from 'bcryptjs';
import { Op, QueryTypes, type Transaction } from 'sequelize';
import { User, UserSession } from '../db/models.js';
import { sequelize } from '../db/index.js';
import { env } from '../config/env.js';
import { createRefreshToken, hashToken, signAccessToken, signMfaChallenge } from './tokens.js';
import crypto from 'node:crypto';

const GENERIC_LOGIN_ERROR = 'Invalid credentials';
type RefreshTokenRow = { id: string; session_id: string; consumed_at: Date | null; expires_at: Date };

async function storeRefreshToken(sessionId: string, token: string, expiresAt: Date, transaction: Transaction) {
  await sequelize.query(
    `INSERT INTO identity.session_refresh_tokens (session_id, token_hash, expires_at)
     VALUES (:sessionId, :tokenHash, :expiresAt)`,
    { replacements: { sessionId, tokenHash: hashToken(token), expiresAt }, transaction }
  );
}

export async function login(identifier: string, password: string) {
  const user = await User.findOne({ where: { [Op.or]: [
    { email: identifier.toLowerCase() }, { phone: identifier }
  ] } });
  if (!user || user.status !== 'active' || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new Error(GENERIC_LOGIN_ERROR);
  }
  const mfaRows = await sequelize.query<{ enabled_at: Date | null }>(
    `SELECT enabled_at FROM identity.user_mfa WHERE user_id=:userId AND enabled_at IS NOT NULL`,
    { replacements: { userId: user.id }, type: QueryTypes.SELECT }
  );
  if (mfaRows.length) {
    await sequelize.query(`DELETE FROM identity.mfa_login_challenges WHERE expires_at < now() - interval '1 day'`);
    const challengeId = crypto.randomUUID();
    await sequelize.query(
      `INSERT INTO identity.mfa_login_challenges (id,user_id,expires_at) VALUES (:id,:userId,now()+interval '5 minutes')`,
      { replacements: { id: challengeId, userId: user.id } }
    );
    return { mfaRequired: true as const, challengeToken: signMfaChallenge(user.id, challengeId), expiresInSeconds: 300 };
  }
  const refreshToken = createRefreshToken();
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_DAYS * 86400_000);
  const session = await sequelize.transaction(async transaction => {
    const created = await UserSession.create({
      userId: user.id, refreshTokenHash: hashToken(refreshToken), expiresAt, revokedAt: null
    }, { transaction });
    await storeRefreshToken(created.id, refreshToken, expiresAt, transaction);
    return created;
  });
  return { mfaRequired: false as const, accessToken: signAccessToken(user.id, session.id), refreshToken, expiresAt, user: {
    id: user.id, email: user.email, phone: user.phone, displayName: user.displayName
  } };
}

export async function refresh(refreshToken: string) {
  const oldHash = hashToken(refreshToken);
  const result = await sequelize.transaction(async transaction => {
    let tokenRows = await sequelize.query<RefreshTokenRow>(
      `SELECT id, session_id, consumed_at, expires_at
         FROM identity.session_refresh_tokens
        WHERE token_hash = :tokenHash FOR UPDATE`,
      { replacements: { tokenHash: oldHash }, type: QueryTypes.SELECT, transaction }
    );
    let tokenRow = tokenRows[0];

    // Backward compatibility for sessions issued before the token-history migration.
    if (!tokenRow) {
      const legacy = await UserSession.findOne({ where: { refreshTokenHash: oldHash }, transaction, lock: transaction.LOCK.UPDATE });
      if (!legacy) return { invalid: true as const };
      await sequelize.query(
        `INSERT INTO identity.session_refresh_tokens (session_id, token_hash, consumed_at, expires_at)
         VALUES (:sessionId, :tokenHash, now(), :expiresAt) ON CONFLICT (token_hash) DO NOTHING`,
        { replacements: { sessionId: legacy.id, tokenHash: oldHash, expiresAt: legacy.expiresAt }, transaction }
      );
      tokenRow = { id: '', session_id: legacy.id, consumed_at: null, expires_at: legacy.expiresAt };
    }

    const session = await UserSession.findByPk(tokenRow.session_id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!session) return { invalid: true as const };

    if (tokenRow.consumed_at) {
      // Commit revocation before returning the generic invalid-token response.
      if (!session.revokedAt) {
        session.revokedAt = new Date();
        await session.save({ transaction });
      }
      return { reused: true as const };
    }
    if (session.revokedAt || session.expiresAt <= new Date() || tokenRow.expires_at <= new Date()) {
      return { invalid: true as const };
    }
    const user = await User.findByPk(session.userId, { transaction });
    if (!user || user.status !== 'active') return { invalid: true as const };

    const nextToken = createRefreshToken();
    const now = new Date();
    if (tokenRow.id) {
      await sequelize.query(
        `UPDATE identity.session_refresh_tokens SET consumed_at = :now WHERE id = :id AND consumed_at IS NULL`,
        { replacements: { now, id: tokenRow.id }, transaction }
      );
    } else {
      await sequelize.query(
        `UPDATE identity.session_refresh_tokens SET consumed_at = :now WHERE session_id = :sessionId AND token_hash = :tokenHash AND consumed_at IS NULL`,
        { replacements: { now, sessionId: session.id, tokenHash: oldHash }, transaction }
      );
    }
    await storeRefreshToken(session.id, nextToken, session.expiresAt, transaction);
    session.refreshTokenHash = hashToken(nextToken);
    await session.save({ transaction });
    return { accessToken: signAccessToken(user.id, session.id, Boolean(session.mfaVerifiedAt)), refreshToken: nextToken, expiresAt: session.expiresAt };
  });
  if ('reused' in result || 'invalid' in result) throw new Error('Invalid refresh token');
  return result;
}

export async function logout(refreshToken: string) {
  const tokenHash = hashToken(refreshToken);
  await sequelize.transaction(async transaction => {
    const rows = await sequelize.query<{ session_id: string }>(
      `SELECT session_id FROM identity.session_refresh_tokens WHERE token_hash = :tokenHash FOR UPDATE`,
      { replacements: { tokenHash }, type: QueryTypes.SELECT, transaction }
    );
    if (rows[0]) {
      await UserSession.update({ revokedAt: new Date() }, { where: { id: rows[0].session_id, revokedAt: null }, transaction });
    } else {
      await UserSession.update({ revokedAt: new Date() }, { where: { refreshTokenHash: tokenHash, revokedAt: null }, transaction });
    }
  });
}

export async function revokeAllSessions(userId: string) {
  const [count] = await UserSession.update(
    { revokedAt: new Date() },
    { where: { userId, revokedAt: null, expiresAt: { [Op.gt]: new Date() } } }
  );
  return { revokedSessions: count };
}
