import jwt from 'jsonwebtoken';
import { randomUUID, randomBytes } from 'node:crypto';
import { pool } from '../db.js';
import { config } from '../config.js';
import { AppError, ensure } from '../errors.js';
import { matches } from '../services/crypto.js';
export const cookieName = 'college_session';
const cookieOptions = { httpOnly:true, secure:config.production, sameSite:'strict', path:'/' };
export const clearCookie = res => res.clearCookie(cookieName, cookieOptions);
export const safeUser = user => ({ id:user.id, role:user.role, name:user.name, username:user.username,
  register_number:user.register_number, department:user.department, email:user.email, phone:user.phone,
  date_of_birth:user.date_of_birth, study_year:user.study_year, advisor_id:user.advisor_id,
  parent_phone:user.parent_phone, native_address:user.native_address, has_photo:Boolean(user.has_photo) });
export async function startSession(conn, user, remember) {
  const sid = randomUUID(), csrfToken = randomBytes(32).toString('hex');
  const seconds = remember ? config.rememberDays * 86400 : config.sessionHours * 3600;
  await conn.execute('INSERT INTO sessions(id,user_id,token_version,csrf_token,expires_at) VALUES(?,?,?,?,?)',
    [sid,user.id,user.token_version,csrfToken,new Date(Date.now() + seconds * 1000)]);
  const token = jwt.sign({ role:user.role, ver:user.token_version },config.jwtSecret,
    { algorithm:'HS256', subject:String(user.id), jwtid:sid, issuer:'college-leave-portal', audience:'college-browser', expiresIn:seconds });
  return { token, csrfToken, seconds, remember, user:safeUser(user) };
}
export function setSession(res, session) {
  res.cookie(cookieName, session.token, { ...cookieOptions, ...(session.remember ? { maxAge:session.seconds * 1000 } : {}) });
  return { user:session.user, csrfToken:session.csrfToken };
}
export async function authenticate(req, res, next) {
  const raw = req.cookies[cookieName];
  if (!raw) return next(new AppError(401, 'Please log in to continue.'));
  let token;
  try { token = jwt.verify(raw,config.jwtSecret,{ algorithms:['HS256'], issuer:'college-leave-portal', audience:'college-browser' }); }
  catch { clearCookie(res); return next(new AppError(401,'Your session expired. Please log in again.')); }
  try {
    const [[user]] = await pool.execute(`SELECT u.id,u.role,u.name,u.username,u.register_number,u.department,u.email,u.phone,
      u.parent_phone,u.native_address,u.date_of_birth,u.study_year,u.advisor_id,(u.profile_image IS NOT NULL) AS has_photo,u.token_version,s.csrf_token
      FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.id=? AND u.id=? AND s.expires_at>UTC_TIMESTAMP(3)
      AND s.token_version=u.token_version AND u.is_verified=1`, [token.jti,token.sub]);
    ensure(user && user.role === token.role && user.token_version === token.ver,401,'Your session expired. Please log in again.');
    req.user = user; req.sessionId = token.jti;
    if (!['GET','HEAD','OPTIONS'].includes(req.method)) ensure(matches(req.get('X-CSRF-Token'),user.csrf_token),403,'Refresh the page and try again.');
    next();
  } catch (error) { next(error); }
}
export const authorize = (...roles) => (req,res,next) => roles.includes(req.user.role) ? next() : next(new AppError(403,'You do not have permission for this action.'));
