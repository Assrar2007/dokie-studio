import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fakeProvider, PNG, start, tempDir } from './helpers.mjs';
const connect = async s => { const b = await s.ok('/api/bootstrap'); s.use({ 'X-Frame-Token': b.token }); return b; };

test('local server: access rules', async t => {
  const s = await start(await tempDir(t)); t.after(s.stop);
  assert.equal((await s.call('/api/decks', {})).status, 403); const b = await connect(s); assert.equal(b.hosted, false);
  assert.equal((await s.call('/api/decks', {}, { Origin: 'http://evil.example' })).status, 403);
  const http = await import('node:http'), status = await new Promise(r => http.get({ port: s.port, host: '127.0.0.1', path: '/api/bootstrap', headers: { Host: 'evil.example' } }, x => { x.resume(); r(x.statusCode); })); assert.equal(status, 403);
  for (const p of ['/..%2fserver.mjs', '/%2e%2e/package.json', '/uploads/..%2f..%2fdata%2fsustainability-example.json', '/exports/..%2f..%2fpackage.json']) assert.ok([403, 404].includes((await s.call(p)).status), p);
  assert.match((await s.call('/')).headers.get('content-security-policy'), /script-src 'self'/); assert.equal((await s.call('/api/sources/fetch-url', { url: `http://127.0.0.1:${s.port}/` })).status, 400);
});
test('local server: work survives a restart and old decks are backed up', async t => {
  const dir = await tempDir(t); await mkdir(path.join(dir, 'data')); const old = JSON.stringify({ id: 'mine', title: 'Mine', theme: 'forest', slides: [{ id: 'a', layout: 'hero', title: 'Hello' }] }); await writeFile(path.join(dir, 'data/mine.json'), old);
  let s = await start(dir); t.after(() => s.stop()); await connect(s); const d = await s.ok('/api/decks/mine'); assert.equal(d.slides[0].surface, 'photo'); assert.equal(await readFile(path.join(dir, 'data/mine.json'), 'utf8'), old, 'opening must not rewrite the file');
  const img = await s.ok('/api/assets', { data: PNG }); assert.match(img.url, /^\/uploads\/[\w-]+\.png$/); d.slides[0].background = img.url; d.title = 'Changed'; await s.ok('/api/decks', d); assert.equal(await readFile(path.join(dir, 'data/backups/mine.v1.json'), 'utf8'), old);
  const doc = await s.ok('/api/library/upload', { name: 'notes.txt', data: Buffer.from('Reference text').toString('base64') }); assert.equal(doc.extracted.text, 'Reference text'); await Promise.all(Array.from({ length: 5 }, (_, i) => s.ok('/api/library/upload', { name: `n${i}.txt`, data: 'YQ==' })));
  await s.stop(); s = await start(dir); await connect(s); const again = await s.ok('/api/decks/mine'); assert.equal(again.title, 'Changed'); const r = await s.call(img.url); assert.equal(r.status, 200); assert.match(r.headers.get('content-security-policy'), /sandbox/); assert.deepEqual(Buffer.from(await r.arrayBuffer()), Buffer.from(PNG, 'base64'));
  const lib = await s.ok('/api/library'); assert.equal(lib.uploads.filter(u => /txt$/.test(u.name)).length, 6); assert.ok(lib.outputs.find(o => o.id === 'mine').cover.slide); assert.ok((await readdir(path.join(dir, 'data'))).every(f => !f.endsWith('.tmp')));
  for (const k of ['pptx', 'html']) { const e = await s.call('/api/export/' + k, again); assert.equal(e.status, 200, k); assert.equal(e.headers.get('x-missing-images') || '0', '0'); assert.ok((await e.arrayBuffer()).byteLength > 3000); } assert.equal((await s.call('/api/export/pdf', again)).status, 501);
  await s.ok('/api/library/rename', { id: 'mine', newName: 'Renamed' }); assert.equal((await s.ok('/api/decks/mine')).title, 'Renamed'); await s.ok('/api/library/delete', { id: 'mine' }); assert.equal((await s.call('/api/decks/mine')).status, 404);
});
test('local server: unsafe or broken input is refused', async t => {
  const s = await start(await tempDir(t)); t.after(s.stop); await connect(s);
  for (const name of ['x.html', 'x.svg', 'x.js', 'x']) assert.equal((await s.call('/api/library/upload', { name, data: 'YQ==' })).status, 400, name); assert.equal((await s.call('/api/assets', { data: 'YWJj' })).status, 400); assert.equal((await s.call('/api/decks', '{bad')).status, 400);
  assert.equal((await s.call('/api/library/delete', { id: '../package' })).status, 400); assert.equal((await s.call('/api/library/delete', { id: 'sustainability-example' })).status, 400); assert.equal((await s.call('/api/nothing', {})).status, 404); assert.equal((await s.call('/api/constructor', {})).status, 404);
  const d = await s.ok('/api/generate', { mode: 'starter', id: 'proposal' }); assert.equal(d.slides.length, 7); assert.ok((await s.ok('/api/generate/visual', { prompt: 'Cover', style: 'orbits' })).url.endsWith('.svg'));
});
test('local server: provider keys stay on the server', async t => {
  const dir = await tempDir(t), s = await start(dir); t.after(s.stop); await connect(s); let mode = 'ok';
  const p = await fakeProvider(t, b => mode === 'ok' ? { content: { ready: true, title: 'T', theme: 'studio', slides: ['One', 'Two', 'Three'].map(x => ({ title: x, message: 'm', layout: 'cards' })), subtitle: 's', notes: 'n', takeaway: 't', blocks: [{ title: 'A', body: 'b' }, { title: 'C', body: 'd' }, { title: 'E', body: 'f' }] } } : mode === 'junk' ? { content: 'no json' } : { status: 401, content: 'bad key sk-secret123456 used' }), KEY = 'sk-test-KEEPSECRET99';
  const saved = await s.ok('/api/models/save', { name: 'Fake', baseUrl: p.url, model: 'm1', apiKey: KEY, select: true }), all = async () => JSON.stringify([saved, await s.ok('/api/models'), await s.ok('/api/bootstrap')]) + await readFile(path.join(dir, 'data/provider-profiles.json'), 'utf8');
  assert.ok(!(await all()).includes('KEEPSECRET')); assert.equal((await s.ok('/api/models/test', { id: saved.id })).ok, true); assert.equal(p.seen.at(-1).auth, 'Bearer ' + KEY);
  const outline = await s.ok('/api/outline', { topic: 'T', count: 3 }), stream = (await (await s.call('/api/generate/deck', { brief: { topic: 'T' }, outline })).text()).trim().split('\n').map(l => JSON.parse(l)); assert.equal(stream.at(-1).type, 'done'); assert.equal((await s.ok('/api/decks/' + stream.at(-1).deck.id)).slides.length, 3);
  mode = 'junk'; assert.equal((await s.call('/api/outline', { topic: 'T' })).status, 400); mode = 'denied'; const r = await s.call('/api/outline', { topic: 'T' }), e = await r.json(); assert.equal(r.status, 502); assert.match(e.error, /API key/); assert.ok(!e.error.includes('secret123456'));
  const other = await fakeProvider(t, () => ({ content: { ready: true } })); await s.ok('/api/models/save', { id: saved.id, name: 'Fake', baseUrl: other.url, model: 'm1' }); await s.ok('/api/models/test', { id: saved.id }); assert.equal(other.seen[0].auth, undefined, 'a key must not follow a changed address');
  assert.equal((await s.call('/api/models/save', { baseUrl: 'http://example.org/v1', model: 'x' })).status, 400); await s.ok('/api/models/remove', { id: saved.id }); assert.equal((await s.ok('/api/models')).profiles.length, 0);
});
