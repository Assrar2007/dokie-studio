// Hosted user accounts, one small private file per email address.
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { fs, ACCOUNTS_ROOT } from './storage.mjs';
import { hashPassword, normalizeEmail, ownerCodeMatches, ownerEmail, passwordMatches } from './auth.mjs';

const fail = (status, message) => Object.assign(new Error(message), { status });
const fileFor = email => path.join(ACCOUNTS_ROOT, createHash('sha256').update(email).digest('hex') + '.json');
async function read(email) { try { return JSON.parse(await fs.readFile(fileFor(email), 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } }
const write = account => fs.writeFile(fileFor(account.email), JSON.stringify(account, null, 2));
const cleanName = v => String(v || '').replace(/\s+/g, ' ').trim().slice(0, 80);

function checkPassword(password) {
  if (typeof password !== 'string' || password.length < 10) throw fail(400, 'Use a password of at least 10 characters.');
  if (password.length > 200) throw fail(400, 'Use a password of at most 200 characters.');
}
/**
 * The OWNER_EMAIL account gets the original workspace and the Dokie account features. Because email
 * addresses are not verified, claiming it needs the owner code (OWNER_CODE) or a Google sign-in.
 */
function ownerClaim(email, code) {
  if (!ownerEmail() || email !== ownerEmail()) return false;
  if (!ownerCodeMatches(code)) throw fail(403, 'This email belongs to the site owner. Enter the owner code, or continue with Google.');
  return true;
}

export const accountExists = async rawEmail => Boolean(normalizeEmail(rawEmail) && await read(normalizeEmail(rawEmail)));

export async function signUp({ email: rawEmail, password, name, ownerCode }) {
  const email = normalizeEmail(rawEmail); if (!email) throw fail(400, 'Enter a valid email address.');
  checkPassword(password);
  const ownerVerified = ownerClaim(email, ownerCode);
  const account = { id: randomUUID(), email, name: cleanName(name), passwordHash: await hashPassword(password), ownerVerified, createdAt: new Date().toISOString() };
  try { await fs.writeFile(fileFor(email), JSON.stringify(account, null, 2), { flag: 'wx' }); }
  catch (e) { if (e.code === 'EEXIST') throw fail(409, 'An account with this email already exists. Sign in instead.'); throw e; }
  return account;
}

export async function signIn({ email: rawEmail, password, ownerCode }) {
  const email = normalizeEmail(rawEmail), account = email ? await read(email) : null;
  if (!await passwordMatches(String(password || ''), account?.passwordHash) || !account) throw fail(401, 'That email and password do not match.');
  if (!account.ownerVerified && ownerCode && email === ownerEmail()) {
    if (!ownerCodeMatches(ownerCode)) throw fail(403, 'That owner code is not right.');
    account.ownerVerified = true; await write(account);
  }
  return account;
}

/** Google has checked the address. A password account with the same address is not taken over. */
export async function signInWithGoogle({ email: rawEmail, sub, name }) {
  const email = normalizeEmail(rawEmail); if (!email || !sub) throw fail(400, 'Google did not share a verified email address.');
  const existing = await read(email);
  if (existing) {
    if (existing.googleId !== sub) throw fail(409, 'This email already has a password account. Sign in with your password.');
    if (email === ownerEmail() && !existing.ownerVerified) { existing.ownerVerified = true; await write(existing); }
    return existing;
  }
  const account = { id: randomUUID(), email, name: cleanName(name), googleId: String(sub), ownerVerified: email === ownerEmail(), createdAt: new Date().toISOString() };
  try { await fs.writeFile(fileFor(email), JSON.stringify(account, null, 2), { flag: 'wx' }); }
  catch (e) { if (e.code === 'EEXIST') return signInWithGoogle({ email, sub, name }); throw e; }
  return account;
}
