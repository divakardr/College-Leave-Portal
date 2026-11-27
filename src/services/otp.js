import { randomUUID } from 'node:crypto';
import { pool, transaction } from '../db.js';
import { config } from '../config.js';
import { AppError, ensure } from '../errors.js';
import { newCode, digest, codeHash, matches, encrypt, decrypt } from './crypto.js';
import { sendCodes } from './delivery.js';

const describe = row => ({ challengeId: row.id, expiresAt: row.expires_at, resendAt: row.resend_at,
  requiresMobile: Boolean(row.mobile_hash), purpose: row.purpose, role: row.role });
export async function createChallenge({ purpose, role, user = null, identifier, payload = null }) {
  const identity = digest(`${role}:${purpose}:${identifier}`);
  const [[rate]] = await pool.execute('SELECT COUNT(*) AS count FROM otp_challenges WHERE identifier_hash=? AND created_at > DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 HOUR)', [identity]);
  ensure(Number(rate.count) < 10, 429, 'Too many verification requests. Please wait an hour.');
  const now = Date.now();
  const row = { id: randomUUID(), purpose, role, expires_at: new Date(now + config.otpTtl * 1000),
    resend_at: new Date(now + config.resendSeconds * 1000), mobile_hash: null };
  const emailCode = newCode(), mobileCode = purpose === 'registration' && config.requireMobile ? newCode() : null;
  row.mobile_hash = mobileCode ? codeHash(row.id, 'mobile', mobileCode) : null;
  await pool.execute(`INSERT INTO otp_challenges(id,purpose,role,user_id,token_version,identifier_hash,payload,email_hash,mobile_hash,expires_at,resend_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?)`, [row.id,purpose,role,user?.id || null,user?.token_version ?? null,identity,
    payload ? encrypt(payload) : null,codeHash(row.id,'email',emailCode),row.mobile_hash,row.expires_at,row.resend_at]);
  if (payload) {
    try { await sendCodes({ challengeId: row.id, email: payload.email, phone: payload.phone, emailCode, mobileCode, purpose }); }
    catch (error) {
      await pool.execute('UPDATE otp_challenges SET consumed_at=UTC_TIMESTAMP(3),payload=NULL WHERE id=?', [row.id]);
      throw error;
    }
  }
  return describe(row);
}

// Call inside a transaction. Return errors instead of throwing so failed-attempt counts COMMIT.
export async function checkChallenge(conn, id, purpose, emailCode, mobileCode) {
  const [[row]] = await conn.execute('SELECT * FROM otp_challenges WHERE id=? FOR UPDATE', [id]);
  if (!row || row.purpose !== purpose || row.consumed_at) return { error: new AppError(400, 'This verification is no longer available. Please start again.') };
  if (row.attempts >= config.maxAttempts) return { error: new AppError(429, 'Too many incorrect attempts. Please start again.') };
  if (row.expires_at.getTime() <= Date.now()) return { error: new AppError(400, 'OTP expired. Please request a new OTP.') };
  const emailOK = /^\d{6}$/.test(String(emailCode)) && matches(row.email_hash, codeHash(id,'email',emailCode));
  const mobileOK = !row.mobile_hash || (/^\d{6}$/.test(String(mobileCode)) && matches(row.mobile_hash, codeHash(id,'mobile',mobileCode)));
  if (!emailOK || !mobileOK || !row.payload) {
    await conn.execute('UPDATE otp_challenges SET attempts=attempts+1 WHERE id=?', [id]);
    return { error: new AppError(400, 'Invalid OTP. Please try again.') };
  }
  return { row, payload: decrypt(row.payload) };
}
export async function consume(conn, id) {
  await conn.execute('UPDATE otp_challenges SET consumed_at=UTC_TIMESTAMP(3),payload=NULL WHERE id=?', [id]);
}
export async function resendChallenge(id) {
  return transaction(async conn => {
    const [[row]] = await conn.execute('SELECT * FROM otp_challenges WHERE id=? FOR UPDATE', [id]);
    ensure(row && !row.consumed_at, 400, 'Please start the verification process again.');
    ensure(row.attempts < config.maxAttempts, 429, 'Too many incorrect attempts. Please start again.');
    ensure(row.resend_count < config.maxResends && Date.now() - row.created_at.getTime() < 30 * 60000, 429, 'Please start again to request a new verification.');
    ensure(Date.now() >= row.resend_at.getTime(), 429, 'Please wait before requesting another OTP.');
    const payload = decrypt(row.payload);
    let emailCode = newCode(), mobileCode = row.mobile_hash ? newCode() : null;
    // Even an unlikely RNG collision must not make the previous code valid again.
    while (matches(row.email_hash, codeHash(id,'email',emailCode))) emailCode = newCode();
    while (mobileCode && matches(row.mobile_hash, codeHash(id,'mobile',mobileCode))) mobileCode = newCode();
    row.expires_at = new Date(Math.min(Date.now() + config.otpTtl * 1000, row.created_at.getTime() + 30 * 60000));
    row.resend_at = new Date(Date.now() + config.resendSeconds * 1000);
    if (payload) await sendCodes({ challengeId:id, email:payload.email, phone:payload.phone, emailCode, mobileCode, purpose:row.purpose });
    await conn.execute('UPDATE otp_challenges SET email_hash=?,mobile_hash=?,expires_at=?,resend_at=?,resend_count=resend_count+1 WHERE id=?',
      [codeHash(id,'email',emailCode),mobileCode ? codeHash(id,'mobile',mobileCode) : null,row.expires_at,row.resend_at,id]);
    return describe(row);
  });
}
