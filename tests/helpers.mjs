import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
export const freePort = () => new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });
export const tempDir = async t => { const d = await mkdtemp(path.join(os.tmpdir(), 'deck-studio-test-')); t.after(() => rm(d, { recursive: true, force: true, maxRetries: 5 })); return d; };
/** Starts a server in its own process with its own data folder. Nothing touches the user's work. */
export async function start(dir, { hosted = false, env = {} } = {}) {
  const port = await freePort(), clean = { ...process.env }; for (const k of ['VERCEL', 'APP_PASSWORD', 'AUTH_SECRET', 'OWNER_EMAIL', 'OWNER_CODE', 'SIGNUPS_OPEN', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'APP_URL', 'USER_STORAGE_MB', 'BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID', 'VERCEL_OIDC_TOKEN', 'DOKIE_MCP_TOKEN']) delete clean[k];
  const args = hosted ? ['--import', './tests/fake-blob.mjs', 'tests/hosted-harness.mjs'] : ['server.mjs'];
  const child = spawn(process.execPath, args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], env: { ...clean, PORT: String(port), ...(hosted ? { VERCEL: '1', FRAME_DATA_DIR: path.join(dir, 'virtual'), FAKE_BLOB_DIR: path.join(dir, 'blob') } : { FRAME_DATA_DIR: path.join(dir, 'data'), FRAME_UPLOADS_ROOT: path.join(dir, 'up'), FRAME_EXPORTS_DIR: path.join(dir, 'exports') }), ...env } });
  let log = ''; child.stderr.on('data', d => { log += d; });
  await new Promise((resolve, reject) => { child.stdout.on('data', d => /ready/.test(d) && resolve()); child.on('exit', c => reject(new Error(`Server exited ${c}: ${log}`))); });
  const base = `http://127.0.0.1:${port}`; let headers = {};
  const call = (p, body, extra = {}) => fetch(base + p, { method: body === undefined ? 'GET' : 'POST', headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers, ...extra }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
  const ok = async (p, body) => { const r = await call(p, body), text = await r.text(); if (!r.ok) throw new Error(`${p}: ${r.status} ${text}`); return JSON.parse(text); };
  const client = () => { let own = {}; const c = (p, body, extra = {}) => fetch(base + p, { method: body === undefined ? 'GET' : 'POST', redirect: 'manual', headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...own, ...extra }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }); const o = async (p, body) => { const r = await c(p, body), text = await r.text(); if (!r.ok) throw new Error(`${p}: ${r.status} ${text}`); return JSON.parse(text); }; return { call: c, ok: o, use: h => { own = { ...own, ...h }; } }; };
  return { base, port, call, ok, client, use: h => { headers = { ...headers, ...h }; }, stop: () => new Promise(r => { if (child.exitCode !== null) return r(); child.once('exit', r); child.kill(); }) };
}
/** A stand-in for an OpenAI-compatible service. */
export async function fakeProvider(t, answer) {
  const seen = []; const s = http.createServer(async (req, res) => { let b = ''; for await (const c of req) b += c; seen.push({ auth: req.headers.authorization, body: JSON.parse(b) }); const { status = 200, content } = answer(JSON.parse(b), req); res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(status === 200 ? { choices: [{ message: { content: typeof content === 'string' ? content : JSON.stringify(content) } }] } : { error: { message: content } })); });
  await new Promise(r => s.listen(0, '127.0.0.1', r)); t.after(() => s.close()); return { url: `http://127.0.0.1:${s.address().port}/v1`, seen };
}
