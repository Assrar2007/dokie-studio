import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PNG, start, tempDir } from './helpers.mjs';
const PASS = 'only-for-this-test-run', env = { APP_PASSWORD: PASS, BLOB_READ_WRITE_TOKEN: 'fake' };
const login = async s => { const r = await s.call('/api/auth/login', { password: PASS }); assert.equal(r.status, 200); const c = r.headers.get('set-cookie'); assert.match(c, /HttpOnly; Secure; SameSite=Strict/); s.use({ Cookie: c.split(';')[0] }); };

test('hosted: everything private needs a session', async t => {
  const s = await start(await tempDir(t), { hosted: true, env }); t.after(s.stop);
  for (const p of ['/api/bootstrap', '/api/library', '/api/models', '/api/decks/sustainability-example', '/uploads/x.png', '/exports/x.pptx']) assert.equal((await s.call(p)).status, 401, p); for (const p of ['/api/decks', '/api/generate/deck', '/api/export/pptx', '/api/models/save', '/api/assets']) assert.equal((await s.call(p, {})).status, 401, p);
  assert.match(await (await s.call('/')).text(), /password/i); assert.equal((await s.call('/editor.html')).status, 404); assert.equal((await s.call('/api/bootstrap', undefined, { Cookie: 'dokie_studio_session=99999999999.forged' })).status, 401);
  assert.equal((await s.call('/api/auth/login', { password: PASS }, { Origin: 'https://evil.example' })).status, 403); await login(s); assert.equal((await s.call('/api/bootstrap')).status, 200); assert.equal((await s.call('/editor.html')).status, 200); assert.equal((await s.call('/api/decks', {}, { Origin: 'https://evil.example' })).status, 403);
  assert.match((await s.call('/api/auth/logout', {})).headers.get('set-cookie'), /Max-Age=0/);
});
test('hosted: repeated wrong passwords are slowed down', async t => { const s = await start(await tempDir(t), { hosted: true, env }); t.after(s.stop); for (let i = 0; i < 10; i++) assert.equal((await s.call('/api/auth/login', { password: 'wrong' })).status, 401); assert.equal((await s.call('/api/auth/login', { password: PASS })).status, 429); });
test('hosted: stays locked when no password is set', async t => { const s = await start(await tempDir(t), { hosted: true, env: { BLOB_READ_WRITE_TOKEN: 'fake' } }); t.after(s.stop); assert.equal((await s.call('/api/auth/login', { password: '' })).status, 503); assert.equal((await s.call('/api/bootstrap')).status, 401); });
test('hosted: decks, uploads and encrypted keys persist in private storage', async t => {
  const dir = await tempDir(t); let s = await start(dir, { hosted: true, env }); t.after(() => s.stop()); await login(s); const b = await s.ok('/api/bootstrap'); assert.equal(b.hosted, true); assert.ok(b.limits.upload < 4.5 * 1048576 * .75);
  const img = await s.ok('/api/assets', { data: PNG }), deck = await s.ok('/api/generate', { mode: 'starter', id: 'case' }); deck.slides[0].background = img.url; await s.ok('/api/decks', deck);
  const m = await s.ok('/api/models/save', { name: 'P', baseUrl: 'https://api.example.com/v1', model: 'x', apiKey: 'sk-HOSTEDSECRET' }); assert.match((await s.ok('/api/models')).ollama.message, /cannot reach Ollama/); for (const u of ['http://127.0.0.1:11434/v1', 'https://localhost/v1']) assert.equal((await s.call('/api/models/save', { baseUrl: u, model: 'x' })).status, 400);
  const keys = (await readdir(path.join(dir, 'blob'))).map(decodeURIComponent); assert.ok(keys.includes(`workspace-data/${deck.id}.json`)); assert.ok(keys.includes(`workspace-data/blob-files${img.url}`), 'existing hosted uploads live under this key'); assert.ok(!(await readFile(path.join(dir, 'blob', encodeURIComponent('workspace-data/provider-profiles.json')), 'utf8')).includes('HOSTEDSECRET'));
  await s.stop(); s = await start(dir, { hosted: true, env }); await login(s); assert.equal((await s.ok('/api/decks/' + deck.id)).slides[0].background, img.url); assert.equal((await s.call(img.url)).status, 200); assert.equal((await s.ok('/api/models')).profiles.find(p => p.id === m.id).hasKey, true);
  const x = await s.call('/api/export/pptx', deck); assert.equal(x.headers.get('x-missing-images'), '0'); assert.ok((await x.arrayBuffer()).byteLength > 5000); await s.ok('/api/library/delete', { id: deck.id }); assert.equal((await s.call('/api/decks/' + deck.id)).status, 404);
});

test('hosted: a project without storage starts and explains what to connect', async t => {
  const s = await start(await tempDir(t), { hosted: true, env: { APP_PASSWORD: env.APP_PASSWORD, BLOB_READ_WRITE_TOKEN: '' } }); t.after(s.stop); assert.equal((await s.call('/')).status, 200); await login(s);
  const r = await s.call('/api/bootstrap'); assert.equal(r.status, 503); assert.match((await r.json()).error, /connect a private Blob store/);
});
test('hosted: a short storage failure recovers and never empties the library', async t => {
  const dir = await tempDir(t), down = path.join(dir, 'blob-down'); let s = await start(dir, { hosted: true, env }); t.after(() => s.stop()); await login(s); await s.ok('/api/generate/visual', { prompt: 'Keep me', topic: 'Keep me', title: 'Keep me' }); const before = (await s.ok('/api/library')).outputs.length; await s.stop();
  await writeFile(down, ''); s = await start(dir, { hosted: true, env }); await login(s); assert.equal((await s.call('/api/library')).status, 503); await rm(down); assert.equal((await s.ok('/api/library')).outputs.length, before);
});
