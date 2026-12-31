// Writing-model profiles and requests. Profiles are saved without keys being readable by the browser.
import path from 'node:path';
import { randomUUID, createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { fs, DATA_ROOT, IS_VERCEL, workspacePrefix } from './storage.mjs';
import { publicRequest } from './net-guard.mjs';
import { providerKeyFor } from './auth.mjs';

const FILE = path.join(DATA_ROOT, 'provider-profiles.json'), OLLAMA = 'http://127.0.0.1:11434', memoryKeys = new Map();
const desktop = () => globalThis.deckStudioDesktop;
// Hosted keys are sealed with a key that belongs to the signed-in user's workspace.
const hostedKey = () => providerKeyFor(workspacePrefix() || 'owner');
// Before accounts, the owner's keys were sealed with a key made from APP_PASSWORD. They stay readable while it is set.
let legacy;
const legacyKey = () => workspacePrefix() === '' && (process.env.APP_PASSWORD || '').length >= 16 ? legacy ||= scryptSync(process.env.APP_PASSWORD, 'deck-studio-provider-keys', 32) : null;
const cacheId = id => `${workspacePrefix() || ''}:${id}`;
const openGcm = (b, key) => { const d = createDecipheriv('aes-256-gcm', key, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'); };

/** Where a key is kept: encrypted in the private store (hosted), by Windows (desktop), or memory only. */
export const keyStorage = () => IS_VERCEL ? 'encrypted' : desktop()?.encrypt ? 'windows' : 'session';
function seal(id, key) {
  memoryKeys.set(cacheId(id), key);
  if (IS_VERCEL) { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', hostedKey(), iv), data = Buffer.concat([c.update(key, 'utf8'), c.final()]); return 'gcm:' + Buffer.concat([iv, c.getAuthTag(), data]).toString('base64'); }
  if (desktop()?.encrypt) return 'win:' + desktop().encrypt(key);
  return '';
}
function open(profile) {
  if (memoryKeys.has(cacheId(profile.id))) return memoryKeys.get(cacheId(profile.id));
  const v = profile.secret || '';
  try {
    if (v.startsWith('gcm:')) { const b = Buffer.from(v.slice(4), 'base64'); try { return openGcm(b, hostedKey()); } catch (e) { if (!legacyKey()) throw e; return openGcm(b, legacyKey()); } }
    if (v.startsWith('win:') && desktop()?.decrypt) return desktop().decrypt(v.slice(4));
  } catch { throw new Error(`The saved key for “${profile.name}” can no longer be read. Edit the profile and enter it again.`); }
  return '';
}
async function load() { try { const v = JSON.parse(await fs.readFile(FILE, 'utf8')); return { active: v.active || '', profiles: Array.isArray(v.profiles) ? v.profiles : [] }; } catch (e) { if (e.code === 'ENOENT') return { active: '', profiles: [] }; throw e; } }
async function store(state) { const tmp = `${FILE}.${randomUUID()}.tmp`; await fs.writeFile(tmp, JSON.stringify(state, null, 2)); await fs.rename(tmp, FILE); }
const isLoopback = u => ['localhost', '127.0.0.1', '[::1]'].includes(new URL(u).hostname);
const publicProfile = p => ({ id: p.id, name: p.name, baseUrl: p.baseUrl, model: p.model, local: isLoopback(p.baseUrl), hasKey: Boolean(p.secret || memoryKeys.get(cacheId(p.id))) });

export async function ollamaModels() {
  if (IS_VERCEL) return { available: false, models: [], message: 'This hosted app runs on Vercel, so it cannot reach Ollama on your computer. Use the Windows app for local models.' };
  try {
    const r = await fetch(`${OLLAMA}/api/tags`, { signal: AbortSignal.timeout(2500) }); if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const models = ((await r.json()).models || []).filter(m => !/embed|bge-|minilm/i.test(m.name)).map(m => ({ name: m.name, size: m.size || 0, parameters: m.details?.parameter_size || '', quantization: m.details?.quantization_level || '' })).sort((a, b) => a.name.localeCompare(b.name));
    return { available: true, models, message: models.length ? '' : 'Ollama is running but has no models. Install one with “ollama pull”, then refresh.' };
  } catch { return { available: false, models: [], message: 'Ollama is not running. Start it, then refresh.' }; }
}
export async function modelState() {
  const [state, ollama] = await Promise.all([load(), ollamaModels()]);
  let active = null;
  if (state.active.startsWith('ollama:')) { const name = state.active.slice(7); active = { kind: 'ollama', id: state.active, name, model: name, local: true, ready: ollama.models.some(m => m.name === name) }; }
  else if (state.active) { const p = state.profiles.find(x => x.id === state.active); if (p) active = { kind: 'profile', ...publicProfile(p), ready: true }; }
  if (!active && ollama.models.length) { const m = ollama.models.find(x => x.name === 'qwen2.5-coder:7b') || ollama.models[0]; active = { kind: 'ollama', id: 'ollama:' + m.name, name: m.name, model: m.name, local: true, ready: true }; }
  return { active, ollama, profiles: state.profiles.map(publicProfile), keyStorage: keyStorage(), hosted: IS_VERCEL };
}
export async function selectModel(id) {
  const state = await load();
  if (!String(id).startsWith('ollama:') && !state.profiles.some(p => p.id === id)) throw new Error('That model profile no longer exists.');
  if (String(id).startsWith('ollama:') && !(await ollamaModels()).models.some(m => 'ollama:' + m.name === id)) throw new Error('That model is not installed in Ollama.');
  state.active = String(id); await store(state); return modelState();
}
export async function saveProfile(v) {
  let u; try { u = new URL(String(v.baseUrl || '').trim()); } catch { throw new Error('Enter the full address, starting with https://.'); }
  if (u.username || u.password || u.search || u.hash) throw new Error('Enter only the address. The key goes in its own field.');
  if (!(u.protocol === 'https:' || u.protocol === 'http:' && !IS_VERCEL && isLoopback(u.href))) throw new Error(IS_VERCEL ? 'The hosted app needs an https:// address that is reachable from the internet.' : 'Use https:// for remote providers. http:// is only for this computer.');
  if (IS_VERCEL && isLoopback(u.href)) throw new Error('That address points to the Vercel server, not your computer. Use the Windows app for local models.');
  const model = String(v.model || '').trim().slice(0, 200); if (!model) throw new Error('Enter the model name exactly as the provider lists it.');
  const state = await load(), old = state.profiles.find(p => p.id === v.id), id = old?.id || randomUUID(), baseUrl = u.href.replace(/\/$/, '');
  const p = { id, name: String(v.name || model).trim().slice(0, 80), baseUrl, model, secret: old?.secret || '' };
  // A saved key is never sent to a different server than the one it was entered for.
  if (old && new URL(old.baseUrl).origin !== u.origin) { p.secret = ''; memoryKeys.delete(cacheId(id)); }
  if (v.removeKey) { p.secret = ''; memoryKeys.delete(cacheId(id)); }
  if (String(v.apiKey || '').trim()) p.secret = seal(id, String(v.apiKey).trim());
  state.profiles = old ? state.profiles.map(x => x.id === id ? p : x) : [...state.profiles, p];
  if (v.select) state.active = id;
  await store(state); return { id, ...(await modelState()) };
}
export async function removeProfile(id) { const state = await load(); state.profiles = state.profiles.filter(p => p.id !== id); if (state.active === id) state.active = ''; memoryKeys.delete(cacheId(id)); await store(state); return modelState(); }

export function parseJson(content) {
  const text = String(content || '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, '').trim();
  try { return JSON.parse(text); } catch {}
  const a = text.indexOf('{'), b = text.lastIndexOf('}');
  if (a >= 0 && b > a) try { return JSON.parse(text.slice(a, b + 1)); } catch {}
  throw Object.assign(new Error('The model returned an answer that could not be read. Your work has not changed. Try again, or choose another model.'), { code: 'BAD_OUTPUT' });
}
function providerError(status, text, name) {
  let detail = ''; try { const v = JSON.parse(text); detail = v.error?.message || v.error || v.message || ''; } catch {}
  detail = String(typeof detail === 'string' ? detail : '').replace(/\b(sk|key|gsk|pk)[-_][\w-]{6,}/gi, '[key hidden]').slice(0, 240);
  const hint = status === 401 || status === 403 ? 'It did not accept the API key or this account has no access.' : status === 404 ? 'Check the address and model name.' : status === 429 ? 'A rate limit or quota was reached. Limits are set by the provider.' : status === 402 ? 'The provider needs payment or credit.' : status >= 500 ? 'The provider had a problem. Try again later.' : 'The request was not accepted.';
  return Object.assign(new Error(`${name} answered HTTP ${status}. ${hint}${detail ? ` It said: “${detail}”` : ''}`), { code: 'PROVIDER', status });
}
/** Asks the active model for JSON matching a schema. */
export async function askModel({ system, user, schema, maxTokens = 900, temperature = .35, signal, id }) {
  const state = await modelState(); let active = state.active;
  if (id) active = id.startsWith('ollama:') ? { kind: 'ollama', model: id.slice(7), name: id.slice(7) } : { kind: 'profile', ...state.profiles.find(p => p.id === id) };
  if (!active?.model) throw Object.assign(new Error(IS_VERCEL ? 'No writing model is connected. Add a provider in Settings, or use an outline or starting point.' : `No writing model is ready. ${state.ollama.message} You can also use an outline or starting point.`), { code: 'NO_MODEL' });
  const limit = AbortSignal.timeout(300000), stop = signal ? AbortSignal.any([signal, limit]) : limit, messages = [{ role: 'system', content: system }, { role: 'user', content: user }];
  if (active.kind === 'ollama') {
    const context = Math.min(16384, Math.max(4096, Math.ceil((system.length + user.length) / 3.2) + maxTokens + 256));
    let r; try { r = await fetch(`${OLLAMA}/api/chat`, { method: 'POST', signal: stop, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: active.model, messages, stream: true, format: schema || 'json', keep_alive: '10m', options: { temperature, num_ctx: context, num_predict: maxTokens } }) }); }
    catch (e) { if (stop.aborted) throw e; throw Object.assign(new Error('Ollama stopped responding. Start it, then try again.'), { code: 'PROVIDER' }); }
    if (!r.ok) throw providerError(r.status, await r.text(), 'Ollama');
    let text = '', rest = ''; const decoder = new TextDecoder();
    for await (const chunk of r.body) { rest += decoder.decode(chunk, { stream: true }); const lines = rest.split('\n'); rest = lines.pop(); for (const l of lines) if (l.trim()) { const v = JSON.parse(l); if (v.error) throw Object.assign(new Error(`Ollama reported: ${String(v.error).slice(0, 240)}`), { code: 'PROVIDER' }); text += v.message?.content || ''; } }
    return parseJson(text);
  }
  const profile = (await load()).profiles.find(p => p.id === active.id), key = open(profile), headers = { 'Content-Type': 'application/json', ...(key ? { Authorization: `Bearer ${key}` } : {}) }, url = profile.baseUrl + '/chat/completions';
  const send = async json => {
    const body = JSON.stringify({ model: profile.model, messages: [{ role: 'system', content: system + (schema ? `\nReturn only JSON that matches this JSON Schema:\n${JSON.stringify(schema)}` : '') }, messages[1]], ...(json ? { response_format: { type: 'json_object' } } : {}) });
    if (isLoopback(url)) { const r = await fetch(url, { method: 'POST', redirect: 'error', headers, body, signal: stop }); return { ok: r.ok, status: r.status, text: await r.text() }; }
    return publicRequest(url, { method: 'POST', headers: { ...headers, 'Content-Length': Buffer.byteLength(body) }, body, httpsOnly: true, timeout: 300000, signal: stop });
  };
  let r; try { r = await send(true); if (r.status === 400 || r.status === 422) r = await send(false); }
  catch (e) { if (stop.aborted || e.code === 'EPRIVATE') throw e; throw Object.assign(new Error(`Could not reach ${profile.name}. ${e.message}`), { code: 'PROVIDER' }); }
  if (!r.ok) throw providerError(r.status, r.text, profile.name);
  let reply; try { reply = JSON.parse(r.text); } catch { throw Object.assign(new Error(`${profile.name} did not return a chat-completions response. Check the address.`), { code: 'PROVIDER' }); }
  return parseJson(reply.choices?.[0]?.message?.content);
}
export async function testModel(id) {
  const start = Date.now(), r = await askModel({ id, system: 'You check connections. Reply with JSON only.', user: 'Return {"ready": true}.', schema: { type: 'object', properties: { ready: { type: 'boolean' } }, required: ['ready'] }, maxTokens: 30 });
  if (typeof r !== 'object') throw new Error('The model answered, but not in the expected format.');
  return { ok: true, ms: Date.now() - start };
}
