import { createHmac, createHash, timingSafeEqual } from 'node:crypto';

const COOKIE = 'dokie_studio_session';
const SESSION_SECONDS = 8 * 60 * 60;
const password = () => process.env.APP_PASSWORD || '';

export function authConfigured() {
  return password().length >= 16;
}

export function passwordMatches(candidate) {
  if (!authConfigured() || typeof candidate !== 'string') return false;
  const expected = createHash('sha256').update(password()).digest();
  const provided = createHash('sha256').update(candidate).digest();
  return timingSafeEqual(expected, provided);
}

function signature(expires) {
  return createHmac('sha256', password()).update(`dokie-studio:${expires}`).digest('base64url');
}

export function hasSession(req) {
  if (!authConfigured()) return false;
  const raw = String(req.headers.cookie || '').split(';').map(part => part.trim()).find(part => part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  if (!raw) return false;
  const [expiryText, supplied] = raw.split('.');
  const expiry = Number(expiryText);
  if (!Number.isSafeInteger(expiry) || expiry <= Math.floor(Date.now() / 1000) || !supplied) return false;
  const expected = Buffer.from(signature(expiry));
  const actual = Buffer.from(supplied);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function sessionCookie() {
  const expires = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  return `${COOKIE}=${expires}.${signature(expires)}; Path=/; Max-Age=${SESSION_SECONDS}; HttpOnly; Secure; SameSite=Strict`;
}

export function clearSessionCookie() {
  return `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;
}

export function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}
