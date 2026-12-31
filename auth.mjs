// Hosted accounts: password hashes, signed session cookies and per-user key material.
import { createHash, createHmac, hkdfSync, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);
const COOKIE = 'dokie_session', OAUTH_COOKIE = 'dokie_oauth';
const SESSION_SECONDS = 30 * 24 * 60 * 60;
const secret = () => process.env.AUTH_SECRET || '';
const subkey = purpose => Buffer.from(hkdfSync('sha256', secret(), 'dokie-studio', purpose, 32));

/** Accounts need AUTH_SECRET: a random value of at least 32 characters, set in the Vercel project. */
export const authConfigured = () => secret().length >= 32;
export const googleConfigured = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

export function normalizeEmail(value) {
  const email = String(value || '').trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '';
}
export const ownerEmail = () => normalizeEmail(process.env.OWNER_EMAIL);
/** OWNER_CODE is a separate value from AUTH_SECRET, so the signing secret is never typed into a page. */
export function ownerCodeMatches(code) {
  const expected = process.env.OWNER_CODE || '';
  if (expected.length < 12 || typeof code !== 'string' || !code) return false;
  const a = createHash('sha256').update(code).digest(), b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

// ---------- passwords ----------
const N = 16384, R = 8, P = 1, LENGTH = 32;
export async function hashPassword(password) {
  const salt = randomBytes(16), hash = await scryptAsync(password, salt, LENGTH, { N, r: R, p: P });
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64')}$${hash.toString('base64')}`;
}
const DUMMY = 'scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';
/** Always does the same work, so a missing account takes as long as a wrong password. */
export async function passwordMatches(password, stored) {
  const [kind, n, r, p, salt, hash] = String(stored || DUMMY).split('$');
  if (kind !== 'scrypt') return false;
  const expected = Buffer.from(hash, 'base64'), actual = await scryptAsync(String(password), Buffer.from(salt, 'base64'), expected.length, { N: Number(n), r: Number(r), p: Number(p) });
  return Boolean(stored) && expected.length === actual.length && timingSafeEqual(expected, actual);
}

// ---------- signed values ----------
const sign = (purpose, text) => createHmac('sha256', subkey(purpose)).update(text).digest('base64url');
function sealValue(purpose, value) { const text = Buffer.from(JSON.stringify(value)).toString('base64url'); return `${text}.${sign(purpose, text)}`; }
function openValue(purpose, raw) {
  if (!authConfigured() || !raw) return null;
  const [text, supplied] = raw.split('.'); if (!text || !supplied) return null;
  const expected = Buffer.from(sign(purpose, text)), actual = Buffer.from(supplied);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try { const v = JSON.parse(Buffer.from(text, 'base64url').toString('utf8')); return Number.isSafeInteger(v.x) && v.x > Math.floor(Date.now() / 1000) ? v : null; } catch { return null; }
}
const readCookie = (req, name) => String(req.headers.cookie || '').split(';').map(part => part.trim()).find(part => part.startsWith(`${name}=`))?.slice(name.length + 1);
const cookie = (name, value, seconds) => `${name}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Lax`;

/** The signed-in user, or null. `owner` is true only for the verified OWNER_EMAIL account while OWNER_EMAIL still names it. */
export function readSession(req) {
  const v = openValue('session', readCookie(req, COOKIE));
  if (!v || typeof v.u !== 'string' || typeof v.e !== 'string') return null;
  return { id: v.u, email: v.e, name: v.n || '', owner: Boolean(v.o) && v.e === ownerEmail() };
}
export function sessionCookie(account) {
  const x = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  return cookie(COOKIE, sealValue('session', { u: account.id, e: account.email, n: account.name || '', o: account.ownerVerified ? 1 : 0, x }), SESSION_SECONDS);
}
export const clearSessionCookie = () => cookie(COOKIE, '', 0);

/** Google sign-in keeps a short-lived, signed state value so the answer can be matched to this browser. */
export function oauthCookie(state, verifier) { return cookie(OAUTH_COOKIE, sealValue('oauth', { s: state, v: verifier, x: Math.floor(Date.now() / 1000) + 600 }), 600); }
export const readOauthState = req => { const v = openValue('oauth', readCookie(req, OAUTH_COOKIE)); return { state: v?.s || '', verifier: v?.v || '' }; };
export const clearOauthCookie = () => cookie(OAUTH_COOKIE, '', 0);

/** Each workspace gets its own key for saved provider keys, so one user's key cannot open another's. */
export const providerKeyFor = workspaceId => Buffer.from(hkdfSync('sha256', secret(), `workspace:${workspaceId}`, 'provider-keys', 32));

export function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}
