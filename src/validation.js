import { ensure } from './errors.js';
export function text(value, label, min = 1, max = 100) {
  ensure(typeof value === 'string', 400, `${label} is required.`);
  const clean = value.trim();
  ensure(clean.length >= min && clean.length <= max && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(clean), 400, `${label} must contain ${min}–${max} characters.`);
  return clean;
}
export function email(value) {
  const clean = text(value, 'Email', 3, 190).toLowerCase();
  ensure(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean), 400, 'Enter a valid email address.');
  return clean;
}
export function phone(value, countryCode = '+91') {
  let clean = text(value, 'Phone number', 10, 25).replace(/[\s()-]/g, '');
  if (/^\d{10}$/.test(clean)) clean = countryCode + clean;
  ensure(/^\+[1-9]\d{9,14}$/.test(clean), 400, 'Enter a 10-digit Indian number or an international number such as +919876543210.');
  return clean;
}
export function password(value, confirmation) {
  ensure(typeof value === 'string' && value.length >= 10 && Buffer.byteLength(value, 'utf8') <= 72,
    400, 'Password must have at least 10 characters and at most 72 UTF-8 bytes.');
  ensure(/[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value) && /[^a-zA-Z0-9]/.test(value),
    400, 'Use an uppercase letter, a lowercase letter, a number and a symbol.');
  ensure(value === confirmation, 400, 'Passwords do not match.');
  return value;
}
export function role(value) {
  ensure(['student','advisor','hod','admin'].includes(value), 400, 'Choose Student, HOD or Admin.'); return value;
}
export function username(value) {
  const clean = text(value, 'Username', 3, 60).toLowerCase();
  ensure(/^[a-z0-9_.-]+$/.test(clean), 400, 'Username may contain letters, numbers, dots, underscores and hyphens.'); return clean;
}
export function id(value) { ensure(/^\d{1,18}$/.test(String(value)), 400, 'Invalid record ID.'); return String(value); }
export function challengeId(value) { ensure(typeof value === 'string' && /^[a-f0-9-]{36}$/.test(value), 400, 'Start the verification process again.'); return value; }
export function dateOnly(value) {
  ensure(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value), 400, 'Use a valid date.');
  const time = Date.parse(value + 'T00:00:00Z');
  ensure(Number.isFinite(time) && new Date(time).toISOString().slice(0,10) === value, 400, 'Use a valid calendar date.');
  return value;
}
export function today(timezone = 'Asia/Kolkata') {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year:'numeric', month:'2-digit', day:'2-digit' }).format(new Date());
}
export function leaveDates(from, to, { timezone = 'Asia/Kolkata', allowPast = false, maxDays = 30 } = {}) {
  const start = dateOnly(from), end = dateOnly(to);
  ensure(end >= start, 400, 'To date must be the same as or after From date.');
  ensure(allowPast || start >= today(timezone), 400, 'Leave cannot start in the past.');
  const days = Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1;
  ensure(days <= maxDays, 400, `One request can cover at most ${maxDays} days.`);
  return { start, end, days };
}
export function pagination(query) {
  const page = Math.min(100000, Math.max(1, Number.parseInt(query.page, 10) || 1));
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 10));
  return { page, limit, offset: (page - 1) * limit };
}
