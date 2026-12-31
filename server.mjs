import http from 'node:http';
import path from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import { fs, DATA_ROOT as DATA, PUBLIC_ROOT as PUBLIC, UPLOAD_PUBLIC_ROOT, UPLOADS_ROOT as UPLOADS, EXPORTS_ROOT, IS_VERCEL } from './storage.mjs';
import { authConfigured, clearSessionCookie, hasSession, passwordMatches, sameOrigin, sessionCookie } from './auth.mjs';
import { callDokie, dokieConfigured, probeDokie } from './dokie.mjs';
import { normalizeDeck, outlineToDeck } from './public/lib/model.mjs';
import { exampleDeck } from './public/lib/seed.mjs';
import { starterDeck } from './public/lib/starters.mjs';
import { initLibraryStore, inOrder, getLibrary, addUpload, renameLibraryItem, deleteLibraryItem, saveOutput, generateDraft, generateLongScroll, generateVisual, fetchUrlContent } from './library-store.mjs';
import { searchOpenSource, importFile } from './sources.mjs';
import { askModel, modelState, removeProfile, saveProfile, selectModel, testModel } from './providers.mjs';
import { buildDeck, cleanBrief, planOutline, refineSlide } from './generate.mjs';
import { buildPptx, imageSize } from './export-pptx.mjs';
import { buildHtml } from './export-html.mjs';

const PORT = Number(process.env.PORT || 4321), TOKEN = randomBytes(24).toString('hex'), VERSION = '0.3.0';
const MB = 1024 * 1024, IMAGE_LIMIT = 8 * MB;
const LOCAL_HOSTS = ['127.0.0.1:' + PORT, 'localhost:' + PORT];
const fail = (status, message, code) => Object.assign(new Error(message), { status, ...(code ? { code } : {}) });

const catalog = JSON.parse(await fs.readFile(path.join(PUBLIC, 'assets/catalog.json'), 'utf8'));
const sampleFile = path.join(DATA, 'sustainability-example.json');
async function prepareStorage() {
  await fs.mkdir(DATA, { recursive: true });
  await fs.mkdir(UPLOADS, { recursive: true });
  await initLibraryStore(DATA, UPLOAD_PUBLIC_ROOT);
  try { await fs.access(sampleFile); } catch (e) { if (e.code !== 'ENOENT') throw e; await fs.writeFile(sampleFile, JSON.stringify(exampleDeck(catalog), null, 2)); }
}
/** Hosted storage is opened on first use, so a storage problem gives a clear message and is tried again, instead of stopping the site. */
let preparing;
const storageReady = () => preparing ||= prepareStorage().catch(e => {
  preparing = undefined; console.error('Storage is not ready:', e.message);
  throw fail(503, process.env.BLOB_READ_WRITE_TOKEN ? 'Private storage did not respond. Try again in a moment.' : 'Private storage is not connected. In Vercel, connect a private Blob store to this project, then redeploy.', 'STORAGE');
});
if (!IS_VERCEL) await prepareStorage();

// ---------- storage helpers ----------
const safeId = id => { if (!/^[\w-]{1,80}$/.test(id)) throw fail(400, 'Invalid deck ID.'); return id; };
const deckFile = id => path.join(DATA, safeId(id) + '.json');
async function writeAtomic(file, text) { const tmp = `${file}.${randomUUID()}.tmp`; await fs.writeFile(tmp, text); await fs.rename(tmp, file); }
async function saveDeck(input) {
  const deck = normalizeDeck(input), file = deckFile(deck.id);
  // The first save of an older deck keeps an untouched copy of the original file.
  const old = await fs.readFile(file, 'utf8').catch(e => { if (e.code === 'ENOENT') return ''; throw e; });
  if (old && !(JSON.parse(old).schema >= 2)) {
    const backup = path.join(DATA, 'backups', deck.id + '.v1.json');
    try { await fs.access(backup); } catch (e) { if (e.code !== 'ENOENT') throw e; await fs.mkdir(path.dirname(backup), { recursive: true }); await fs.writeFile(backup, old); }
  }
  await writeAtomic(file, JSON.stringify(deck, null, 2));
  return deck;
}
async function listDecks() {
  const files = (await fs.readdir(DATA)).filter(n => n.endsWith('.json') && !/^(dokie-projects|library-|provider-)/.test(n));
  const decks = await Promise.all(files.map(async n => { try { const d = JSON.parse(await fs.readFile(path.join(DATA, n), 'utf8')); return Array.isArray(d.slides) ? { id: d.id, title: d.title, count: d.slides.length, updatedAt: d.updatedAt } : null; } catch { return null; } }));
  return decks.filter(Boolean).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
}
async function listAssets() {
  const uploads = (await fs.readdir(UPLOADS)).filter(n => /\.(png|jpe?g|webp)$/i.test(n)).map(n => ({ id: n, url: '/uploads/' + n, label: 'Uploaded image', credit: 'Your upload', category: 'Uploads' }));
  return [...catalog, ...uploads];
}
const readImage = url => {
  if (!/^\/(assets|uploads)\/[\w.-]+\.(png|jpe?g|webp)$/i.test(url)) throw fail(400, 'Use an image from the library.');
  return fs.readFile(url.startsWith('/uploads/') ? path.join(UPLOADS, path.basename(url)) : path.join(PUBLIC, url.slice(1)));
};
const PROJECTS = path.join(DATA, 'dokie-projects.json');
const readProjects = async () => { try { return JSON.parse(await fs.readFile(PROJECTS, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return []; throw e; } };
const editProjects = change => inOrder(async () => { const next = await change(await readProjects()); await writeAtomic(PROJECTS, JSON.stringify(next.slice(0, 100), null, 2)); });

// ---------- optional Dokie account ----------
const dokieData = r => r.structured ?? r.messages.find(x => x && typeof x === 'object') ?? r.messages.join('\n');
function findIn(value, keys, accept) {
  if (!value || typeof value !== 'object') return null;
  for (const k of keys) if (accept(value[k])) return String(value[k]);
  for (const v of Object.values(value)) { const found = findIn(v, keys, accept); if (found) return found; }
  return null;
}
const projectIdOf = v => findIn(v, ['projectId', 'project_id', 'id'], x => typeof x === 'string' || typeof x === 'number');
const projectUrlOf = v => findIn(v, ['projectUrl', 'project_url', 'url'], x => typeof x === 'string' && /^https:\/\/([\w-]+\.)?dokie\.ai\//i.test(x));
async function updateDokie(projectId, result) {
  const data = dokieData(result); let project = null;
  await editProjects(list => { project = list.find(x => x.projectId === projectId) || null; if (project) Object.assign(project, { status: data, projectUrl: projectUrlOf(data) || project.projectUrl, updatedAt: new Date().toISOString() }); return list; });
  return { project, result };
}

// ---------- request helpers ----------
async function body(req) {
  let length = 0; const chunks = [];
  for await (const c of req) { length += c.length; if (length > 28 * MB) throw fail(413, 'That file is too large. Keep files below 18 MB.'); chunks.push(c); }
  if (!length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw fail(400, 'The request could not be read.'); }
}
const json = (res, status, data) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); };
const fileName = (title, ext) => `${String(title).normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 80) || 'presentation'}.${ext}`;
/** Sent in pieces: Vercel limits buffered responses to 4.5 MB but not streamed ones. */
async function sendFile(res, type, name, data, extra = {}) {
  res.writeHead(200, { 'Content-Type': type, 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store', ...extra });
  const buf = Buffer.from(data);
  for (let i = 0; i < buf.length; i += 512 * 1024) if (!res.write(buf.subarray(i, i + 512 * 1024))) await new Promise(r => { res.once('drain', r); res.once('close', r); });
  res.end();
}
function abortOnClose(res) { const c = new AbortController(); res.on('close', () => { if (!res.writableFinished) c.abort(); }); return c.signal; }
const attempts = new Map();
function throttled(req) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',')[0].trim(), now = Date.now(), recent = (attempts.get(ip) || []).filter(t => now - t < 10 * 60000);
  if (attempts.size > 5000) attempts.clear();
  attempts.set(ip, recent); return { blocked: recent.length >= 10, miss: () => recent.push(now), clear: () => attempts.delete(ip) };
}

// ---------- API ----------
const GET = {
  '/api/bootstrap': async () => ({ app: 'dokie-deck-studio', version: VERSION, hosted: IS_VERCEL, token: TOKEN, assets: await listAssets(), decks: await listDecks(), model: (await modelState()).active, dokieConfigured: dokieConfigured(), limits: { upload: IS_VERCEL ? 3 * MB : 18 * MB, image: IS_VERCEL ? 3 * MB : IMAGE_LIMIT }, capabilities: { pdf: Boolean(globalThis.deckStudioDesktop?.renderPdf) } }),
  '/api/models': () => modelState(),
  '/api/library': () => getLibrary(DATA, UPLOAD_PUBLIC_ROOT, EXPORTS_ROOT),
  '/api/dokie/projects': async () => ({ projects: await readProjects(), configured: dokieConfigured() }),
  '/api/dokie/health': () => probeDokie()
};
const POST = {
  '/api/models/select': v => selectModel(v.id),
  '/api/models/save': v => saveProfile(v),
  '/api/models/remove': v => removeProfile(v.id),
  '/api/models/test': v => testModel(v.id),
  '/api/decks': v => saveDeck(v),
  '/api/outline': (v, { signal }) => planOutline(v, { signal }),
  '/api/generate': async (v, { signal }) => {
    if (v.mode === 'sample') return saveDeck({ ...exampleDeck(catalog), id: randomUUID() });
    if (v.mode === 'starter') return saveDeck({ ...starterDeck(v.id), slides: starterDeck(v.id).slides, id: randomUUID() });
    if (v.mode === 'outline') return saveDeck(outlineToDeck(v.content, v.title, v.theme));
    const input = { topic: v.title, direction: v.prompt, count: v.count, sources: v.content ? [{ title: 'Pasted source', text: v.content }] : [] };
    return saveDeck((await buildDeck(input, await planOutline(input, { signal }), { signal, theme: v.theme })).deck);
  },
  '/api/refine': (v, { signal }) => refineSlide(v, { signal }),
  '/api/import': v => importFile(v),
  '/api/assets': async v => {
    const buf = Buffer.from(String(v.data || ''), 'base64'), size = imageSize(buf);
    if (buf.length > IMAGE_LIMIT) throw fail(413, 'Use an image smaller than 8 MB.');
    const ext = buf.readUInt32BE?.(0) === 0x89504e47 ? 'png' : buf[0] === 255 && buf[1] === 216 ? 'jpg' : buf.toString('latin1', 8, 12) === 'WEBP' ? 'webp' : '';
    if (!ext || !size?.w || !size?.h) throw fail(400, 'Upload a PNG, JPEG or WebP image.');
    const name = `${randomUUID()}.${ext}`; await fs.writeFile(path.join(UPLOADS, name), buf);
    return { url: '/uploads/' + name, ...size, assets: await listAssets() };
  },
  '/api/library/upload': v => inOrder(async () => {
    const item = await addUpload(DATA, UPLOAD_PUBLIC_ROOT, v); let extracted = null, notice = '';
    if (!/\.(png|jpe?g|webp)$/i.test(item.name)) try { extracted = await importFile({ name: item.name, data: v.data }); } catch (e) { notice = e.message; }
    return { item, extracted, notice };
  }),
  '/api/library/rename': v => inOrder(() => { if (v.type !== 'upload') safeId(v.id); return renameLibraryItem(DATA, v); }),
  '/api/library/delete': v => inOrder(() => { if (v.type !== 'upload') safeId(v.id); return deleteLibraryItem(DATA, UPLOAD_PUBLIC_ROOT, v); }),
  '/api/sources/fetch-url': v => fetchUrlContent(v.url),
  '/api/sources/search': async v => {
    const query = String(v.query || '').trim(), types = [...new Set((Array.isArray(v.types) ? v.types : []).filter(x => ['wikipedia', 'openalex', 'crossref', 'arxiv', 'europepmc'].includes(x)))];
    if (!query || query.length > 500) throw fail(400, 'Enter a topic of 1–500 characters to search the selected sources.');
    const settled = await Promise.allSettled(types.map(t => searchOpenSource(t, query)));
    return { results: settled.flatMap(r => r.status === 'fulfilled' ? r.value : []), unavailable: settled.flatMap((r, i) => r.status === 'rejected' ? [{ source: types[i], message: r.reason?.name === 'TimeoutError' ? 'Timed out' : r.reason?.message || 'Unavailable' }] : []) };
  },
  '/api/generate/draft': (v, { signal }) => writeOutput(v, 'draft', q => generateDraft(q, o => askModel({ ...o, signal }))),
  '/api/generate/longscroll': (v, { signal }) => writeOutput(v, 'longscroll', q => generateLongScroll(q, o => askModel({ ...o, signal }))),
  '/api/generate/visual': v => writeOutput(v, 'visual', q => generateVisual(q, UPLOAD_PUBLIC_ROOT)),
  '/api/tasks/rename': async v => { let project; await editProjects(list => { project = list.find(x => x.localId === v.taskId || x.projectId === v.taskId); if (!project) throw fail(404, 'Task not found.'); project.topic = String(v.newTitle || '').trim().slice(0, 1000); project.updatedAt = new Date().toISOString(); return list; }); return { success: true, project }; },
  '/api/tasks/delete': async v => { await editProjects(list => list.filter(x => x.localId !== v.taskId && x.projectId !== v.taskId)); return { success: true }; },
  '/api/dokie/create': async v => {
    const topic = String(v.topic || '').trim(), context = String(v.context || '').trim();
    if (!topic || topic.length > 1000 || context.length > 30000) throw fail(400, 'Enter a topic below 1,000 characters and context below 30,000 characters.');
    const kind = v.kind === 'image' ? 'image' : 'presentation', result = await callDokie(kind === 'image' ? 'create_image' : 'create_ppt', { topic, ...(context ? { context } : {}) }), data = dokieData(result);
    const project = { localId: randomUUID(), kind, topic, context, projectId: projectIdOf(data), projectUrl: projectUrlOf(data), status: data, createdAt: new Date().toISOString() };
    await editProjects(list => [project, ...list]); return { project, result };
  },
  '/api/dokie/status': async v => { const id = String(v.projectId || '').trim(); if (!id || id.length > 160) throw fail(400, 'A Dokie project ID is required.'); return updateDokie(id, await callDokie('get_project_status', { projectId: id, ...(v.projectUrl ? { projectUrl: String(v.projectUrl) } : {}) })); },
  '/api/dokie/reply': async v => { const id = String(v.projectId || '').trim(), message = String(v.message || '').trim(); if (!id || !message || message.length > 10000) throw fail(400, 'Select a project and enter a message below 10,000 characters.'); return updateDokie(id, await callDokie('reply_dokie', { projectId: id, message, ...(v.projectUrl ? { projectUrl: String(v.projectUrl) } : {}) })); }
};
async function writeOutput(v, type, make) {
  const output = await make(v); await inOrder(() => saveOutput(DATA, output));
  if (v.taskId) await editProjects(list => { const p = list.find(x => x.localId === v.taskId); if (p) (p.outputs ||= []).unshift({ id: output.id, type, title: output.title, url: output.url }); return list; });
  return output;
}
/** Streams one JSON object per line so the browser can show each slide as it is written. */
async function generateStream(v, res) {
  const signal = abortOnClose(res), outline = v.outline; cleanBrief(v.brief);
  if (!Array.isArray(outline?.slides) || !outline.slides.length) throw fail(400, 'Plan an outline first.');
  const known = new Set((await listAssets()).map(a => a.url)), images = (Array.isArray(v.images) ? v.images : []).filter(i => known.has(i?.url)).slice(0, 12);
  res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
  const send = e => res.write(JSON.stringify(e) + '\n');
  try { const { deck, warnings } = await buildDeck(v.brief, outline, { onEvent: send, signal, images, theme: v.theme, size: v.size }); send({ type: 'done', deck: await saveDeck({ ...deck, typography: v.typography, accent: v.accent }), warnings }); }
  catch (e) { if (!signal.aborted) send({ type: 'error', message: messageFor(e) }); }
  res.end();
}
const messageFor = e => e.name === 'TimeoutError' ? 'The model took too long to answer. Try fewer slides or a smaller model. Your saved work has not changed.' : e.code === 'ENOSPC' ? 'This disk is full, so nothing was saved.' : e.message || 'The request failed.';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.pdf': 'application/pdf', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.csv': 'text/csv; charset=utf-8', '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
const APP_CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; frame-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'";
async function serveStatic(p, res) {
  let relative; try { relative = decodeURIComponent(p === '/' ? '/index.html' : p); } catch { throw fail(400, 'Invalid address.'); }
  const user = relative.startsWith('/uploads/') || relative.startsWith('/exports/'), root = relative.startsWith('/exports/') ? path.dirname(EXPORTS_ROOT) : relative.startsWith('/uploads/') ? UPLOAD_PUBLIC_ROOT : PUBLIC;
  const file = relative.startsWith('/exports/') ? path.join(EXPORTS_ROOT, path.basename(relative)) : path.resolve(root, '.' + relative);
  if (!file.startsWith(root + path.sep)) throw fail(403, 'Path not allowed.');
  const buf = await fs.readFile(file), ext = path.extname(file).toLowerCase();
  res.writeHead(200, { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': user ? 'private, no-cache' : 'no-cache', 'Content-Security-Policy': user ? "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox" : APP_CSP, ...(user && !/\.(png|jpe?g|webp|svg)$/.test(ext) ? { 'Content-Disposition': `attachment; filename="${path.basename(file).replace(/[^\w.-]/g, '_')}"` } : {}) });
  res.end(buf);
}

async function handle(req, res) {
  const host = req.headers.host || LOCAL_HOSTS[0];
  if (!IS_VERCEL && !LOCAL_HOSTS.includes(host)) return json(res, 403, { error: 'Local access only.' });
  const p = new URL(req.url, 'http://' + host).pathname, read = ['GET', 'HEAD'].includes(req.method);
  if (IS_VERCEL) {
    if (p === '/api/auth/session' && req.method === 'GET') return json(res, 200, { configured: authConfigured(), authenticated: hasSession(req) });
    if (!read && !sameOrigin(req)) return json(res, 403, { error: 'This request must come from this site.' });
    if (p === '/api/auth/login' && req.method === 'POST') {
      if (!authConfigured()) return json(res, 503, { error: 'Set APP_PASSWORD to a passphrase of at least 16 characters in the Vercel project settings.' });
      const gate = throttled(req); if (gate.blocked) return json(res, 429, { error: 'Too many attempts. Wait ten minutes, then try again.' });
      if (!passwordMatches(String((await body(req)).password || ''))) { gate.miss(); return json(res, 401, { error: 'Incorrect password.' }); }
      gate.clear(); res.setHeader('Set-Cookie', sessionCookie()); return json(res, 200, { authenticated: true });
    }
    if (p === '/api/auth/logout' && req.method === 'POST') { res.setHeader('Set-Cookie', clearSessionCookie()); return json(res, 200, { authenticated: false }); }
    if (!hasSession(req)) {
      if (['/', '/login', '/login.html'].includes(p)) { const page = await fs.readFile(path.join(PUBLIC, 'login.html')); res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'" }); return res.end(page); }
      if (p.startsWith('/api/')) return json(res, 401, { error: 'Sign in to continue.' });
      if (p.startsWith('/uploads/') || p.startsWith('/exports/')) return json(res, 401, { error: 'Sign in to view this file.' });
      if (!['/login.js', '/auth.css'].includes(p) && !p.startsWith('/assets/')) return json(res, 404, { error: 'File not found.' });
    }
    if (p.startsWith('/api/') || p.startsWith('/uploads/')) await storageReady();
  } else if (!read && (req.headers['x-frame-token'] !== TOKEN || req.headers.origin && !LOCAL_HOSTS.some(h => req.headers.origin === 'http://' + h))) return json(res, 403, { error: 'Reload the app to renew your local session.' });

  if (req.method === 'GET' && Object.hasOwn(GET, p)) return json(res, 200, await GET[p]());
  if (req.method === 'GET' && p.startsWith('/api/decks/')) return json(res, 200, normalizeStored(JSON.parse(await fs.readFile(deckFile(p.split('/').at(-1)), 'utf8'))));
  if (req.method === 'POST' && p === '/api/generate/deck') return generateStream(await body(req), res);
  if (req.method === 'POST' && p.startsWith('/api/export/')) {
    const deck = normalizeDeck(await body(req)), kind = p.slice('/api/export/'.length);
    if (kind === 'pptx') { const { buf, missing } = await buildPptx(deck, readImage); return sendFile(res, TYPES['.pptx'], fileName(deck.title, 'pptx'), buf, { 'X-Missing-Images': String(missing.length) }); }
    if (kind === 'html') { const missing = [], page = await buildHtml(deck, readImage, missing); return sendFile(res, TYPES['.html'], fileName(deck.title, 'html'), page, { 'X-Missing-Images': String(missing.length) }); }
    if (kind === 'pdf') { const render = globalThis.deckStudioDesktop?.renderPdf; if (!render) throw fail(501, 'Use Print, then choose “Save as PDF”.'); await saveDeck(deck); return sendFile(res, TYPES['.pdf'], fileName(deck.title, 'pdf'), await render(`http://127.0.0.1:${PORT}/print.html?id=${encodeURIComponent(deck.id)}`)); }
  }
  if (req.method === 'POST' && Object.hasOwn(POST, p)) { const v = await body(req); return json(res, 200, await POST[p](v, { signal: abortOnClose(res) })); }
  if (p.startsWith('/api/')) return json(res, 404, { error: 'API route not found.' });
  if (!read) return json(res, 405, { error: 'Method not allowed.' });
  return serveStatic(p, res);
}
/** Older decks are upgraded in memory only; the stored file changes when the user edits it. */
const normalizeStored = d => ({ ...normalizeDeck(d), updatedAt: d.updatedAt });

const server = http.createServer((req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer');
  handle(req, res).catch(e => {
    if (res.headersSent) return res.destroy();
    if (e.code === 'ENOENT') return json(res, 404, { error: 'File not found.' });
    json(res, e.status && e.code !== 'PROVIDER' ? e.status : e.code === 'PROVIDER' ? 502 : 400, { error: messageFor(e), ...(e.code ? { code: e.code } : {}) });
  });
});
if (!IS_VERCEL) server.listen(PORT, '127.0.0.1', () => console.log(`Deck Studio is ready at http://127.0.0.1:${PORT}`));
export { server };
export default IS_VERCEL ? (req, res) => server.emit('request', req, res) : server;
