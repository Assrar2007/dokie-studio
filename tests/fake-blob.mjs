// Replaces the Vercel Blob SDK with a folder, so hosted storage code runs without an account.
import { registerHooks } from 'node:module';
const source = `
const fs = require('node:fs'), path = require('node:path'), root = process.env.FAKE_BLOB_DIR;
fs.mkdirSync(root, { recursive: true }); const f = k => path.join(root, encodeURIComponent(k));
const priv = o => { if (o?.access !== 'private') throw new Error('Blob access must be private'); };
const info = n => { const s = fs.statSync(path.join(root, n)); return { pathname: decodeURIComponent(n), size: s.size, uploadedAt: s.mtime }; };
module.exports = {
  async put(k, data, o) { priv(o); if (o.allowOverwrite === false && fs.existsSync(f(k))) throw new Error('This blob already exists'); fs.writeFileSync(f(k), data); return { pathname: k }; },
  async get(k, o) { priv(o); if (fs.existsSync(root + '-down')) throw new Error('Service unavailable'); if (!fs.existsSync(f(k))) return null; return { statusCode: 200, stream: new Response(fs.readFileSync(f(k))).body }; },
  async list({ prefix = '', limit = 1000 }) { return { blobs: fs.readdirSync(root).map(info).filter(b => b.pathname.startsWith(prefix)).slice(0, limit) }; },
  async del(k) { fs.rmSync(f(k)); }
};`;
registerHooks({ load(url, context, next) { return url.endsWith('/blob-sdk.cjs') ? { format: 'commonjs', source, shortCircuit: true } : next(url, context); } });
