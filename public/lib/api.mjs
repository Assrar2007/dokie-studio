// One request helper for every page. The local session token lives in memory only.
import { normalizeDeck, uid } from './model.mjs';
let token = '', session = null;
export async function bootstrap() { session = await api('/api/bootstrap'); token = session.token; return session; }
export const limits = () => session?.limits || { upload: 18 * 1048576, image: 8 * 1048576 };
async function request(url, data, signal) {
  let r;
  try { r = await fetch(url, { method: data === undefined ? 'GET' : 'POST', signal, headers: data === undefined ? {} : { 'Content-Type': 'application/json', 'X-Frame-Token': token }, body: data === undefined ? undefined : JSON.stringify(data) }); }
  catch (e) { if (e.name === 'AbortError') throw e; throw new Error('The app is not responding. Check that it is still running, then try again.'); }
  if (r.ok) return r;
  if (r.status === 401) { const e = new Error('Your session ended. Sign in again in another tab, then retry here.'); e.code = 'SIGNED_OUT'; throw e; }
  if (r.status === 413) throw new Error('That is too large for the server. Use a smaller file.');
  if (r.status === 504) throw new Error('The server ran out of time. Try fewer slides.');
  const v = await r.json().catch(() => ({})); throw Object.assign(new Error(v.error || `The request failed (${r.status}).`), { code: v.code });
}
export const api = async (url, data, signal) => (await request(url, data, signal)).json();
export const apiBlob = async (url, data) => { const r = await request(url, data); return { blob: await r.blob(), missing: +(r.headers.get('X-Missing-Images') || 0) }; };
export async function apiStream(url, data, onEvent, signal) {
  const r = await request(url, data, signal), reader = r.body.pipeThrough(new TextDecoderStream()).getReader(); let rest = '', last;
  for (;;) { const { value, done } = await reader.read(); rest += value || ''; const lines = rest.split('\n'); rest = lines.pop(); for (const l of lines) if (l.trim()) { last = JSON.parse(l); if (last.type === 'error') throw new Error(last.message); onEvent(last); } if (done) break; }
  if (last?.type !== 'done') throw new Error('The connection closed before the deck was finished. Your outline is still here, so you can try again.');
  return last;
}
const readBase64 = blob => new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(',')[1] || ''); r.onerror = () => reject(new Error('This file could not be read.')); r.readAsDataURL(blob); });
export async function fileData(file) {
  const max = limits().upload; if (file.size > max) throw new Error(`“${file.name}” is ${(file.size / 1048576).toFixed(1)} MB. The limit is ${Math.floor(max / 1048576)} MB.`);
  if (!file.size) throw new Error(`“${file.name}” is empty.`);
  return { name: file.name, data: await readBase64(file) };
}
/** Uploads a picture, reducing very large ones first so decks and exports stay light. */
export async function uploadImage(file) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Use a PNG, JPEG or WebP image.');
  let bitmap; try { bitmap = await createImageBitmap(file); } catch { throw new Error('That image is damaged or not supported.'); }
  let blob = file; const side = Math.max(bitmap.width, bitmap.height), max = limits().image;
  if (side > 2560 || file.size > max * .8) {
    let k = Math.min(1, 2560 / side);
    for (let i = 0; i < 4; i++, k *= .75) { const c = document.createElement('canvas'); c.width = Math.round(bitmap.width * k); c.height = Math.round(bitmap.height * k); c.getContext('2d').drawImage(bitmap, 0, 0, c.width, c.height); blob = await new Promise(r => c.toBlob(r, file.type === 'image/png' && i < 2 ? 'image/png' : 'image/jpeg', .88)); if (blob.size <= max) break; }
  }
  return api('/api/assets', { name: file.name, data: await readBase64(blob) });
}
/** A project file carries its own uploaded images, so it can be opened on another computer. */
export async function projectFile(deck) {
  const media = {}; let missing = 0;
  for (const url of new Set(deck.slides.map(s => s.background).filter(u => u.startsWith('/uploads/')))) { const r = await fetch(url); if (r.ok) { const b = await r.blob(); media[url] = `data:${b.type};base64,${await readBase64(b)}`; } else missing++; }
  return { blob: new Blob([JSON.stringify({ format: 'deck-studio-project', version: 2, deck, media }, null, 1)], { type: 'application/json' }), missing };
}
export async function importProject(file) {
  let raw; try { raw = JSON.parse(await file.text()); } catch { throw new Error('That file is not a Deck Studio project.'); }
  const source = raw.format === 'deck-studio-project' ? raw.deck : raw, moved = {};
  if (!Array.isArray(source?.slides)) throw new Error('That file does not contain a presentation.');
  for (const [url, data] of Object.entries(raw.media || {})) if (/^data:image\/(png|jpeg|webp);base64,/.test(data)) moved[url] = (await api('/api/assets', { data: data.split(',')[1] })).url;
  return api('/api/decks', { ...normalizeDeck({ ...source, slides: source.slides.map(s => ({ ...s, background: moved[s.background] || s.background })) }), id: uid() });
}
