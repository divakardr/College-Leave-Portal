import { randomInt, randomBytes, createHmac, timingSafeEqual, createCipheriv, createDecipheriv } from 'node:crypto';
import { config } from '../config.js';
export const newCode = () => String(randomInt(100000, 1000000));
export const digest = value => createHmac('sha256', config.otpSecret).update(String(value)).digest('hex');
export const codeHash = (id, channel, code) => digest(`${id}:${channel}:${code}`);
export function matches(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
export function encrypt(value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(config.encryptionKey, 'hex'), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), body].map(x => x.toString('base64')).join('.');
}
export function decrypt(value) {
  if (!value) return null;
  const [iv, tag, body] = value.split('.').map(x => Buffer.from(x, 'base64'));
  const cipher = createDecipheriv('aes-256-gcm', Buffer.from(config.encryptionKey, 'hex'), iv);
  cipher.setAuthTag(tag);
  return JSON.parse(Buffer.concat([cipher.update(body), cipher.final()]).toString('utf8'));
}
