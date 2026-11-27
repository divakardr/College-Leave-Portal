import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { pool, transaction, audit } from '../db.js';
import { config } from '../config.js';
import { ensure, AppError } from '../errors.js';
import * as v from '../validation.js';
import { createChallenge, checkChallenge, consume, resendChallenge } from '../services/otp.js';
import { authenticate, safeUser, startSession, setSession, clearCookie } from '../middleware/auth.js';

export const auth = Router();
const dummyHash = await bcrypt.hash(randomBytes(24).toString('hex'), 12);
async function findAccount(identifier, role) {
  let normalizedPhone = '';
  try { normalizedPhone = v.phone(identifier, config.countryCode); } catch { /* identifier may be email or register number */ }
  const [rows] = await pool.execute(`SELECT id,role,name,username,register_number,department,email,phone,parent_phone,native_address,
    date_of_birth,study_year,advisor_id,password_hash,is_verified,token_version,(profile_image IS NOT NULL) AS has_photo FROM users
    WHERE role=? AND (email=? OR phone=? OR register_number=? OR username=?) LIMIT 2`,
    [role,identifier.toLowerCase(),normalizedPhone,role === 'student' ? identifier.toUpperCase() : '',role !== 'student' ? identifier.toLowerCase() : '']);
  return rows.length === 1 ? rows[0] : null;
}

auth.post('/register', async (req,res) => {
  const body = req.body;
  const data = { name:v.text(body.name,'Student name',2,100), register_number:v.text(body.register_number,'Register number',3,30).toUpperCase(),
    department:v.text(body.department,'Department',2,20), email:v.email(body.email), phone:v.phone(body.phone,config.countryCode),
    parent_phone:v.phone(body.parent_phone,config.countryCode), native_address:v.text(body.native_address,'Native address',5,600) };
  data.date_of_birth=v.text(body.date_of_birth,'Date of birth',10,10);
  ensure(/^\d{4}-\d{2}-\d{2}$/.test(data.date_of_birth) && Number.isFinite(Date.parse(data.date_of_birth)) && new Date(data.date_of_birth).toISOString().slice(0,10)===data.date_of_birth && data.date_of_birth<v.today(config.college.timezone),400,'Choose a valid date of birth in the past.');
  data.study_year=Number(body.study_year);
  ensure(Number.isInteger(data.study_year)&&data.study_year>=1&&data.study_year<=6,400,'Choose your study year.');
  ensure(/^[A-Z0-9/-]+$/.test(data.register_number),400,'Register number may contain letters, numbers, slashes and hyphens.');
  v.password(body.password,body.confirm_password);
  const [[dept]] = await pool.execute('SELECT code FROM departments WHERE code=?',[data.department]);
  ensure(dept,400,'Choose a valid department.');
  const [existing] = await pool.execute('SELECT id FROM users WHERE email=? OR phone=? OR register_number=? LIMIT 1',[data.email,data.phone,data.register_number]);
  ensure(!existing.length,409,'That email, phone or register number is already registered. Try logging in or resetting your password.');
  // Hash before the temporary, encrypted registration record is written.
  data.password_hash = await bcrypt.hash(body.password,12);
  const challenge = await createChallenge({ purpose:'registration',role:'student',identifier:data.email,payload:data });
  res.status(201).json({ ...challenge,message:'Verification codes sent. Your account will be created after verification.' });
});

auth.post('/verify-registration-otp', async (req,res) => {
  const cid = v.challengeId(req.body.challengeId);
  const result = await transaction(async conn => {
    const checked = await checkChallenge(conn,cid,'registration',req.body.otp,req.body.mobileOtp);
    if (checked.error) return checked;
    const d = checked.payload;
    const [inserted] = await conn.execute(`INSERT INTO users(role,name,register_number,department,email,phone,parent_phone,native_address,password_hash,date_of_birth,study_year,is_verified)
      VALUES('student',?,?,?,?,?,?,?,?,?,?,1)`,[d.name,d.register_number,d.department,d.email,d.phone,d.parent_phone,d.native_address,d.password_hash,d.date_of_birth,d.study_year]);
    await consume(conn,cid);
    await audit(conn,inserted.insertId,'STUDENT_REGISTERED');
    return { message:'Account verified. You can now log in.' };
  });
  if (result.error) throw result.error;
  res.status(201).json(result);
});

export async function login(req,res) {
  const role = v.role(req.body.role || 'student');
  const identifier = v.text(req.body.identifier,'Email, phone, register number or username',1,190);
  const supplied = typeof req.body.password === 'string' ? req.body.password : '';
  const user = await findAccount(identifier,role);
  const valid = await bcrypt.compare(supplied.slice(0,256),user?.password_hash || dummyHash);
  ensure(valid && user && user.is_verified && Buffer.byteLength(supplied) <= 72,401,'The login details are incorrect.');
  const challenge = await createChallenge({purpose:'login',role,user,identifier:String(user.id),
    payload:{email:user.email,phone:user.phone,remember:req.body.remember === true}});
  res.json({...challenge,message:'A login code was sent to your registered email.'});
}
auth.post('/login',login);

auth.post('/verify-login-otp', async (req,res) => {
  const cid = v.challengeId(req.body.challengeId);
  const result = await transaction(async conn => {
    const checked = await checkChallenge(conn,cid,'login',req.body.otp);
    if (checked.error) return checked;
    const [[user]] = await conn.execute(`SELECT id,role,name,username,register_number,department,email,phone,parent_phone,native_address,
      date_of_birth,study_year,advisor_id,token_version,(profile_image IS NOT NULL) AS has_photo FROM users WHERE id=? AND is_verified=1 FOR UPDATE`,[checked.row.user_id]);
    if (!user || user.token_version !== checked.row.token_version) return {error:new AppError(400,'Your account changed. Please log in again.')};
    await consume(conn,cid);
    const session = await startSession(conn,user,checked.payload.remember);
    await audit(conn,user.id,'LOGIN');
    return session;
  });
  if (result.error) throw result.error;
  res.json({...setSession(res,result),message:'Login verified.'});
});

export async function forgotPassword(req,res) {
  const role = v.role(req.body.role || 'student');
  const identifier = v.text(req.body.identifier,'Registered email or login ID',1,190);
  const user = await findAccount(identifier,role);
  // A decoy challenge makes the HTTP response the same whether an account exists or not.
  const challenge = await createChallenge({ purpose:'reset',role,user,identifier:user ? String(user.id) : identifier.toLowerCase(),
    payload:user ? { email:user.email,phone:user.phone } : null });
  res.json({...challenge,message:'If an account matches those details, a reset code has been sent to its registered email.'});
}
auth.post('/forgot-password',forgotPassword);

auth.post('/reset-password', async (req,res) => {
  const cid = v.challengeId(req.body.challengeId);
  const password = v.password(req.body.password,req.body.confirm_password);
  const passwordHash = await bcrypt.hash(password,12);
  const result = await transaction(async conn => {
    const checked = await checkChallenge(conn,cid,'reset',req.body.otp);
    if (checked.error) return checked;
    const [[user]] = await conn.execute('SELECT id,token_version FROM users WHERE id=? FOR UPDATE',[checked.row.user_id]);
    if (!user || user.token_version !== checked.row.token_version) return {error:new AppError(400,'This reset is no longer available. Please start again.')};
    await conn.execute('UPDATE users SET password_hash=?,token_version=token_version+1 WHERE id=?',[passwordHash,user.id]);
    await conn.execute('DELETE FROM sessions WHERE user_id=?',[user.id]);
    await conn.execute('UPDATE otp_challenges SET consumed_at=UTC_TIMESTAMP(3),payload=NULL WHERE user_id=? AND consumed_at IS NULL',[user.id]);
    await audit(conn,user.id,'PASSWORD_RESET');
    return {message:'Password reset successfully. Please log in with your new password.'};
  });
  if (result.error) throw result.error;
  clearCookie(res);
  res.json(result);
});

auth.post('/resend-otp', async (req,res) => res.json({...await resendChallenge(v.challengeId(req.body.challengeId)),message:'A new code has been sent. Older codes no longer work.'}));
auth.get('/session',authenticate,(req,res) => res.json({user:safeUser(req.user),csrfToken:req.user.csrf_token}));
auth.post('/logout',authenticate, async (req,res) => {
  await pool.execute('DELETE FROM sessions WHERE id=?',[req.sessionId]);
  clearCookie(res);
  res.json({message:'You have been logged out.'});
});
