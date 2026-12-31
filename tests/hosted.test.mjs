import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PNG, start, tempDir } from './helpers.mjs';
const SECRET = 'only-for-this-test-run-0123456789abcdef', CODE = 'owner-code-for-tests', OWNER = 'owner@example.com';
const env = { AUTH_SECRET: SECRET, OWNER_EMAIL: OWNER, OWNER_CODE: CODE, BLOB_READ_WRITE_TOKEN: 'fake' };
const blobKeys = async dir => (await readdir(path.join(dir, 'blob'))).map(decodeURIComponent);
/** Signs up (or in) a fresh browser and keeps its cookie. */
async function person(s, email, { password = 'a-long-password', signup = true, ownerCode } = {}) {
  const c = s.client(), r = await c.call(signup ? '/api/auth/signup' : '/api/auth/signin', { email, password, ownerCode });
  assert.equal(r.status, 200, await r.clone().text()); const cookie = r.headers.get('set-cookie'); assert.match(cookie, /HttpOnly; Secure; SameSite=Lax/);
  c.use({ Cookie: cookie.split(';')[0] }); return c;
}

test('hosted: everything private needs an account', async t => {
  const s = await start(await tempDir(t), { hosted: true, env }); t.after(s.stop);
  for (const p of ['/api/bootstrap', '/api/library', '/api/models', '/api/decks/sustainability-example', '/uploads/x.png', '/exports/x.pptx']) assert.equal((await s.call(p)).status, 401, p); for (const p of ['/api/decks', '/api/generate/deck', '/api/export/pptx', '/api/models/save', '/api/assets']) assert.equal((await s.call(p, {})).status, 401, p);
  assert.match(await (await s.call('/')).text(), /Sign in/); assert.match(await (await s.call('/signup')).text(), /Create your account/); assert.equal((await s.call('/auth.js')).status, 200); assert.equal((await s.call('/editor.html')).status, 404);
  assert.equal((await s.call('/api/bootstrap', undefined, { Cookie: 'dokie_session=eyJ1IjoieCJ9.forged' })).status, 401);
  assert.equal((await s.call('/api/auth/signup', { email: 'a@example.com', password: 'a-long-password' }, { Origin: 'https://evil.example' })).status, 403);
  for (const [v, why] of [[{ email: 'not-an-email', password: 'a-long-password' }, 'email'], [{ email: 'a@example.com', password: 'short' }, 'password']]) assert.equal((await s.call('/api/auth/signup', v)).status, 400, why);
  const a = await person(s, 'A@Example.com'), b = await a.ok('/api/bootstrap'); assert.equal(b.user.email, 'a@example.com'); assert.equal(b.dokieConfigured, false); assert.equal((await a.call('/editor.html')).status, 200); assert.equal((await a.call('/signin')).status, 302);
  assert.equal((await a.call('/api/decks', {}, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await s.call('/api/auth/signup', { email: 'a@example.com', password: 'another-password' })).status, 409, 'one account per email');
  assert.equal((await s.call('/api/auth/signin', { email: 'a@example.com', password: 'wrong-password' })).status, 401); assert.equal((await s.call('/api/auth/signin', { email: 'nobody@example.com', password: 'a-long-password' })).status, 401);
  await person(s, 'a@example.com', { signup: false });
  assert.match((await a.call('/api/auth/logout', {})).headers.get('set-cookie'), /Max-Age=0/);
});

test('hosted: each account has its own decks, uploads and keys', async t => {
  const dir = await tempDir(t), s = await start(dir, { hosted: true, env }); t.after(s.stop);
  const a = await person(s, 'a@example.com'), b = await person(s, 'b@example.com');
  const img = await a.ok('/api/assets', { data: PNG }), deck = await a.ok('/api/generate', { mode: 'starter', id: 'case' }); deck.slides[0].background = img.url; await a.ok('/api/decks', deck);
  await a.ok('/api/models/save', { name: 'Mine', baseUrl: 'https://api.example.com/v1', model: 'x', apiKey: 'sk-ALICESECRET' });
  assert.equal((await b.call('/api/decks/' + deck.id)).status, 404, 'another user cannot open the deck'); assert.equal((await b.call(img.url)).status, 404, 'or the upload');
  assert.ok(!(await b.ok('/api/bootstrap')).decks.some(d => d.id === deck.id)); assert.equal((await b.ok('/api/models')).profiles.length, 0); assert.ok((await b.ok('/api/library')).uploads.every(u => !u.url?.includes(path.basename(img.url))));
  await b.call('/api/library/delete', { id: deck.id }); assert.equal((await a.call('/api/decks/' + deck.id)).status, 200, 'deleting in one workspace leaves the other alone');
  const keys = await blobKeys(dir), aId = keys.find(k => k.endsWith(`/workspace-data/${deck.id}.json`)); assert.match(aId, /^users\/[\w-]+\/workspace-data\//); assert.ok(!keys.some(k => k.startsWith('workspace-data/')), 'nothing lands in the owner workspace');
  const accounts = keys.filter(k => k.startsWith('accounts/')); assert.equal(accounts.length, 2); for (const k of accounts) { const text = await readFile(path.join(dir, 'blob', encodeURIComponent(k)), 'utf8'); assert.ok(!text.includes('a-long-password')); assert.match(text, /scrypt\$/); }
  const profiles = keys.find(k => k.endsWith('provider-profiles.json')); assert.ok(!(await readFile(path.join(dir, 'blob', encodeURIComponent(profiles)), 'utf8')).includes('ALICESECRET'));
  for (const p of ['/api/dokie/create', '/api/tasks/delete']) assert.equal((await a.call(p, {})).status, 403, p); assert.deepEqual((await a.ok('/api/dokie/projects')).projects, []);
});

test('hosted: the owner account keeps the original workspace and needs the owner code', async t => {
  const dir = await tempDir(t), s = await start(dir, { hosted: true, env }); t.after(s.stop);
  await writeFile(path.join(dir, 'blob', encodeURIComponent('workspace-data/before-accounts.json')), JSON.stringify({ id: 'before-accounts', title: 'Made before accounts', theme: 'studio', slides: [{ id: 'a', layout: 'hero', title: 'Hi' }] }));
  assert.equal((await s.call('/api/auth/signup', { email: OWNER, password: 'a-long-password' })).status, 403); assert.equal((await s.call('/api/auth/signup', { email: OWNER, password: 'a-long-password', ownerCode: 'guess' })).status, 403);
  assert.equal((await s.call('/api/auth/signup', { email: OWNER, password: 'a-long-password', ownerCode: SECRET })).status, 403, 'AUTH_SECRET is not the owner code');
  const owner = await person(s, OWNER, { ownerCode: CODE }), b = await owner.ok('/api/bootstrap'); assert.equal(b.user.owner, true); assert.ok(b.decks.some(d => d.id === 'before-accounts'));
  assert.equal((await owner.ok('/api/dokie/projects')).configured, false, 'allowed, but no Dokie token in tests');
  const again = await person(s, OWNER, { signup: false }); assert.equal((await again.ok('/api/bootstrap')).user.owner, true);
});

test('hosted: an account made before OWNER_EMAIL was set does not become the owner', async t => {
  const dir = await tempDir(t); let s = await start(dir, { hosted: true, env: { ...env, OWNER_EMAIL: '' } }); t.after(() => s.stop());
  await person(s, OWNER); await s.stop(); s = await start(dir, { hosted: true, env });
  const c = await person(s, OWNER, { signup: false }); assert.equal((await c.ok('/api/bootstrap')).user.owner, false);
  assert.equal((await s.call('/api/auth/signin', { email: OWNER, password: 'a-long-password', ownerCode: 'guess' })).status, 403);
  const claimed = await person(s, OWNER, { signup: false, ownerCode: CODE }); assert.equal((await claimed.ok('/api/bootstrap')).user.owner, true);
});

test('hosted: repeated wrong passwords and many sign-ups are slowed down', async t => {
  const s = await start(await tempDir(t), { hosted: true, env }); t.after(s.stop); await person(s, 'a@example.com');
  await person(s, 'b@example.com');
  for (let i = 0; i < 10; i++) { assert.equal((await s.call('/api/auth/signin', { email: 'a@example.com', password: 'wrong-password' })).status, 401); if (i === 5) await person(s, 'b@example.com', { signup: false }); }
  assert.equal((await s.call('/api/auth/signin', { email: 'a@example.com', password: 'a-long-password' })).status, 429, 'signing in to another account does not reset the count');
  for (let i = 0; i < 4; i++) await s.call('/api/auth/signup', { email: `n${i}@example.com`, password: 'a-long-password' }); assert.equal((await s.call('/api/auth/signup', { email: 'late@example.com', password: 'a-long-password' })).status, 429);
});

test('hosted: new sign-ups can be closed', async t => {
  const s = await start(await tempDir(t), { hosted: true, env: { ...env, SIGNUPS_OPEN: 'false' } }); t.after(s.stop);
  assert.equal((await s.call('/api/auth/signup', { email: 'a@example.com', password: 'a-long-password' })).status, 403); assert.equal((await s.ok('/api/auth/session')).signups, false);
});
test('hosted: the exports folder is not shared between accounts', async t => { const s = await start(await tempDir(t), { hosted: true, env }); t.after(s.stop); const a = await person(s, 'a@example.com'); assert.equal((await a.call('/exports/x.pptx')).status, 404); });

test('hosted: stays locked when AUTH_SECRET is missing', async t => {
  const s = await start(await tempDir(t), { hosted: true, env: { BLOB_READ_WRITE_TOKEN: 'fake', AUTH_SECRET: 'too-short' } }); t.after(s.stop);
  assert.equal((await s.call('/api/auth/signup', { email: 'a@example.com', password: 'a-long-password' })).status, 503); assert.equal((await s.ok('/api/auth/session')).configured, false); assert.equal((await s.call('/api/bootstrap')).status, 401);
});

test('hosted: Google sign-in is off until it is configured', async t => {
  let s = await start(await tempDir(t), { hosted: true, env }); t.after(() => s.stop()); assert.equal((await s.call('/api/auth/google')).status, 404); assert.equal((await s.ok('/api/auth/session')).google, false); await s.stop();
  s = await start(await tempDir(t), { hosted: true, env: { ...env, GOOGLE_CLIENT_ID: 'id.apps.googleusercontent.com', GOOGLE_CLIENT_SECRET: 'x', APP_URL: 'https://studio.example' } }); assert.equal((await s.ok('/api/auth/session')).google, true);
  const r = await s.client().call('/api/auth/google'), to = new URL(r.headers.get('location')); assert.equal(r.status, 302); assert.equal(to.host, 'accounts.google.com'); assert.equal(to.searchParams.get('redirect_uri'), 'https://studio.example/api/auth/google/callback'); assert.match(r.headers.get('set-cookie'), /dokie_oauth=.*HttpOnly/);
  const bad = await s.client().call('/api/auth/google/callback?state=forged&code=x'); assert.equal(bad.status, 302); assert.match(bad.headers.get('location'), /^\/signin\?error=/);
});

test('hosted: each workspace has a storage limit', async t => {
  const s = await start(await tempDir(t), { hosted: true, env: { ...env, USER_STORAGE_MB: '0.004' } }); t.after(s.stop); const a = await person(s, 'a@example.com');
  const r = await a.call('/api/library/upload', { name: 'big.txt', data: Buffer.alloc(8000, 97).toString('base64') }); assert.equal(r.status, 413); assert.match((await r.json()).error, /workspace is full/);
});

test('hosted: decks, uploads and encrypted keys persist in private storage', async t => {
  const dir = await tempDir(t); let s = await start(dir, { hosted: true, env }); t.after(() => s.stop()); let a = await person(s, 'a@example.com'); const b = await a.ok('/api/bootstrap'); assert.equal(b.hosted, true); assert.ok(b.limits.upload < 4.5 * 1048576 * .75);
  const img = await a.ok('/api/assets', { data: PNG }), deck = await a.ok('/api/generate', { mode: 'starter', id: 'case' }); deck.slides[0].background = img.url; await a.ok('/api/decks', deck);
  const m = await a.ok('/api/models/save', { name: 'P', baseUrl: 'https://api.example.com/v1', model: 'x', apiKey: 'sk-HOSTEDSECRET' }); assert.match((await a.ok('/api/models')).ollama.message, /cannot reach Ollama/); for (const u of ['http://127.0.0.1:11434/v1', 'https://localhost/v1']) assert.equal((await a.call('/api/models/save', { baseUrl: u, model: 'x' })).status, 400);
  const keys = await blobKeys(dir); assert.ok(keys.some(k => /^users\/[\w-]+\/workspace-data\/blob-files\/uploads\//.test(k) && k.endsWith(path.basename(img.url))));
  await s.stop(); s = await start(dir, { hosted: true, env }); a = await person(s, 'a@example.com', { signup: false }); assert.equal((await a.ok('/api/decks/' + deck.id)).slides[0].background, img.url); assert.equal((await a.call(img.url)).status, 200); assert.equal((await a.ok('/api/models')).profiles.find(p => p.id === m.id).hasKey, true);
  const x = await a.call('/api/export/pptx', deck); assert.equal(x.headers.get('x-missing-images'), '0'); assert.ok((await x.arrayBuffer()).byteLength > 5000); await a.ok('/api/library/delete', { id: deck.id }); assert.equal((await a.call('/api/decks/' + deck.id)).status, 404);
});

test('hosted: a project without storage starts and explains what to connect', async t => {
  const s = await start(await tempDir(t), { hosted: true, env: { ...env, BLOB_READ_WRITE_TOKEN: '' } }); t.after(s.stop); assert.equal((await s.call('/')).status, 200);
  const r = await s.call('/api/auth/signup', { email: 'a@example.com', password: 'a-long-password' }); assert.ok(r.status >= 500, 'accounts need storage too'); assert.match((await r.json()).error, /storage/i);
});
test('hosted: a short storage failure recovers and never empties the library', async t => {
  const dir = await tempDir(t), down = path.join(dir, 'blob-down'); let s = await start(dir, { hosted: true, env }); t.after(() => s.stop()); let a = await person(s, 'a@example.com'); await a.ok('/api/generate/visual', { prompt: 'Keep me', topic: 'Keep me', title: 'Keep me' }); const before = (await a.ok('/api/library')).outputs.length; await s.stop();
  s = await start(dir, { hosted: true, env }); a = await person(s, 'a@example.com', { signup: false }); await writeFile(down, ''); assert.equal((await a.call('/api/library')).status, 503); await rm(down); assert.equal((await a.ok('/api/library')).outputs.length, before);
});
