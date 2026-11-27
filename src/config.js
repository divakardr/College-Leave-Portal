import 'dotenv/config';

const env = process.env;
const integer = (key, fallback, min, max) => {
  const value = Number(env[key] ?? fallback);
  if (!Number.isInteger(value) || value < min || value > max) throw new Error(`Invalid ${key}.`);
  return value;
};
const secret = key => {
  const value = env[key] || '';
  if (value.length < 48 || value.includes('GENERATE_')) throw new Error(`Run npm run setup to generate ${key}.`);
  return value;
};
export const config = {
  production: env.NODE_ENV === 'production',
  host: env.HOST || '127.0.0.1',
  port: integer('PORT', 3000, 1, 65535),
  origin: new URL(env.APP_URL || 'http://localhost:3000').origin,
  trustProxy: integer('TRUST_PROXY_HOPS', 0, 0, 5),
  college: { name: env.COLLEGE_NAME || 'Your Engineering College', shortName: env.COLLEGE_SHORT_NAME || 'College Portal',
    email: env.COLLEGE_EMAIL || 'office@example.edu', phone: env.COLLEGE_PHONE || '', address: env.COLLEGE_ADDRESS || '',
    timezone: env.COLLEGE_TIMEZONE || 'Asia/Kolkata' },
  db: { host: env.DB_HOST || '127.0.0.1', port: integer('DB_PORT', 3306, 1, 65535), user: env.DB_USER || 'root',
    password: env.DB_PASSWORD || '', database: env.DB_NAME || 'college_leave_v2' },
  jwtSecret: secret('JWT_SECRET'), otpSecret: secret('OTP_SECRET'), encryptionKey: secret('DATA_ENCRYPTION_KEY'),
  emailTransport: env.EMAIL_TRANSPORT || 'console', smsProvider: env.SMS_PROVIDER || 'console',
  requireMobile: env.REQUIRE_MOBILE_OTP !== 'false', countryCode: env.DEFAULT_COUNTRY_CODE || '+91',
  otpTtl: integer('OTP_TTL_SECONDS', 300, 30, 900), resendSeconds: integer('OTP_RESEND_SECONDS', 60, 1, 300),
  maxAttempts: integer('OTP_MAX_ATTEMPTS', 5, 1, 10), maxResends: integer('OTP_MAX_RESENDS', 5, 1, 10),
  sessionHours: integer('SESSION_HOURS', 8, 1, 24), rememberDays: integer('REMEMBER_DAYS', 7, 1, 30),
  maxLeaveDays: integer('MAX_LEAVE_DAYS', 30, 1, 366), allowPast: env.ALLOW_PAST_LEAVE === 'true'
};
if (!/^[a-zA-Z0-9_]+$/.test(config.db.database)) throw new Error('DB_NAME can only contain letters, numbers and underscores.');
if (!/^[a-f0-9]{64}$/i.test(config.encryptionKey)) throw new Error('DATA_ENCRYPTION_KEY must be 64 hexadecimal characters.');
if (!['console', 'smtp'].includes(config.emailTransport)) throw new Error('EMAIL_TRANSPORT must be console or smtp.');
if (!['console', 'twilio', 'disabled'].includes(config.smsProvider)) throw new Error('Invalid SMS_PROVIDER.');
if (config.requireMobile && config.smsProvider === 'disabled') throw new Error('Mobile verification requires an SMS provider.');
new Intl.DateTimeFormat('en', { timeZone: config.college.timezone }).format();
if (config.emailTransport === 'smtp' && (!env.EMAIL_HOST || !env.EMAIL_USER || !env.EMAIL_PASSWORD || !env.EMAIL_FROM)) {
  throw new Error('SMTP mode needs EMAIL_HOST, EMAIL_USER, EMAIL_PASSWORD and EMAIL_FROM.');
}
if (config.smsProvider === 'twilio' && (!/^AC[a-f0-9]{32}$/i.test(env.SMS_ACCOUNT_SID || '') || !env.SMS_AUTH_TOKEN || !env.SMS_PHONE_NUMBER)) {
  throw new Error('Twilio mode needs a valid AC... SMS_ACCOUNT_SID, SMS_AUTH_TOKEN and SMS_PHONE_NUMBER.');
}
if (config.production && (!config.origin.startsWith('https://') || config.emailTransport === 'console' || (config.requireMobile && config.smsProvider !== 'twilio'))) {
  throw new Error('Production requires HTTPS, SMTP and a real SMS provider when mobile verification is enabled.');
}
