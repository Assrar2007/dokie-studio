// The slide model: the single source of truth for the editor, presenter and every export.
import { THEMES, TYPOGRAPHY, SIZES, isHex } from './themes.mjs';
import { MOTIFS } from './art.mjs';
import { LAYOUT_INFO } from './layouts.mjs';
export { THEMES, TYPOGRAPHY, SIZES } from './themes.mjs';
export { scene, LAYOUT_INFO } from './layouts.mjs';
export { reviewDeck, reviewSlide } from './check.mjs';

export const SCHEMA = 2;
export const LAYOUTS = Object.keys(LAYOUT_INFO);
export const SURFACES = { paper: 'Light', ink: 'Dark', accent: 'Accent colour', photo: 'Full-slide image' };
export const uid = () => globalThis.crypto.randomUUID();
export const isAssetUrl = v => /^\/(assets|uploads)\/[\w.-]+\.(png|jpe?g|webp)$/i.test(String(v || ''));
const str = (v, max = 500) => String(v ?? '').slice(0, max);
const num = (v, min, max, fallback) => v === '' || v == null || !Number.isFinite(+v) ? fallback : Math.max(min, Math.min(max, +v));

export function makeSlide(input = {}) {
  return { id: uid(), layout: 'cards', title: 'Untitled slide', subtitle: '', eyebrow: '', blocks: [], takeaway: '', sources: [], notes: '', background: '', alt: '', surface: 'paper', art: 'auto', overlay: .62, fontScale: 1, ...input };
}
function cleanBlock(b) {
  const out = { title: str(b?.title, 140), body: str(b?.body, 700) };
  for (const [key, max] of [['label', 40], ['value', 40], ['answer', 160], ['ref', 40]]) if (b?.[key] != null && String(b[key]).trim()) out[key] = str(b[key], max);
  return out;
}
/**
 * Validates any deck and upgrades older files in memory. Version 1 decks always used a full-slide
 * photo, so they keep that surface; their text, notes, sources and order are carried over unchanged.
 */
export function normalizeDeck(raw) {
  if (!raw || !Array.isArray(raw.slides) || !raw.slides.length || raw.slides.length > 60) throw new Error('A deck needs 1–60 slides.');
  const legacy = !(raw.schema >= 2);
  const slides = raw.slides.map((s, i) => {
    if (!s || typeof s !== 'object' || !String(s.title ?? '').trim()) throw new Error(`Slide ${i + 1} needs a title.`);
    const layout = LAYOUT_INFO[s.layout] ? s.layout : 'cards', background = isAssetUrl(s.background) ? s.background : legacy ? '/assets/campus.png' : '';
    const surface = SURFACES[s.surface] ? s.surface : legacy ? 'photo' : 'paper';
    return makeSlide({
      id: /^[\w-]{1,80}$/.test(s.id || '') ? s.id : uid(), layout,
      title: str(s.title, 180), subtitle: str(s.subtitle), eyebrow: str(s.eyebrow, 80), takeaway: str(s.takeaway, 260),
      sources: (Array.isArray(s.sources) ? s.sources : []).slice(0, 12).map(x => str(x, 600)).filter(x => x.trim()), notes: str(s.notes, 12000),
      // Unchecked points from the writing model stay with the slide until someone marks them checked.
      ...(Array.isArray(s.flags) && s.flags.length ? { flags: s.flags.slice(0, 5).map(x => str(x, 300)).filter(Boolean) } : {}),
      background, alt: str(s.alt, 300), surface: surface === 'photo' && !background ? 'ink' : surface, art: MOTIFS[s.art] ? s.art : 'auto',
      overlay: num(s.overlay, .15, .92, .62), fontScale: num(s.fontScale, .75, 1.25, 1),
      blocks: (Array.isArray(s.blocks) ? s.blocks : []).slice(0, 17).map(cleanBlock)
    });
  });
  const seen = new Set();
  for (const s of slides) { if (seen.has(s.id)) s.id = uid(); seen.add(s.id); }
  const references = (Array.isArray(raw.references) ? raw.references : []).slice(0, 40).filter(r => r && String(r.title || '').trim())
    .map((r, i) => ({ id: str(r.id || `S${i + 1}`, 40), title: str(r.title, 300), url: /^https?:\/\//i.test(r.url || '') ? str(r.url, 600) : '', kind: str(r.kind, 40) }));
  return {
    schema: SCHEMA, id: /^[\w-]{1,80}$/.test(raw.id || '') ? raw.id : uid(), title: str(raw.title || slides[0].title, 160),
    theme: THEMES[raw.theme] ? raw.theme : 'forest', typography: TYPOGRAPHY[raw.typography] ? raw.typography : legacy ? 'classic' : '', accent: isHex(raw.accent) ? raw.accent : '',
    size: SIZES[raw.size] ? raw.size : '16:9', motion: ['none', 'fade', 'rise'].includes(raw.motion) ? raw.motion : 'rise',
    ...(raw.brief && typeof raw.brief === 'object' ? { brief: Object.fromEntries(['topic', 'audience', 'purpose', 'tone', 'direction'].map(k => [k, str(raw.brief[k], 1000)])) } : {}),
    references, slides, ...(raw.createdAt ? { createdAt: str(raw.createdAt, 40) } : {}), updatedAt: new Date().toISOString()
  };
}

export function outlineToDeck(text, title = 'Untitled deck', theme = 'studio') {
  if (!String(text || '').trim()) throw new Error('Paste an outline or import a source first.');
  let parts = text.trim().split(/\n\s*---+\s*\n|\n(?=#{1,2}\s)/).filter(x => x.trim());
  if (parts.length === 1) {
    const lines = text.split('\n').map(x => x.trim()).filter(Boolean); parts = [];
    for (let i = 0; i < lines.length; i += 5) parts.push(lines.slice(i, i + 5).join('\n'));
  }
  const rotation = ['cards', 'editorial', 'split', 'flow'];
  const slides = parts.slice(0, 60).map((part, i, all) => {
    const lines = part.split('\n').map(x => x.replace(/^#+\s*|^[-*•]\s*/, '').trim()).filter(Boolean), heading = lines.shift() || `Slide ${i + 1}`;
    const cover = i === 0 && lines.length < 3, last = i > 1 && i === all.length - 1 && lines.length < 3;
    const blocks = lines.map(l => { const k = l.indexOf(':'); return k > 0 && k < 60 ? { title: l.slice(0, k), body: l.slice(k + 1).trim() } : { title: l, body: '' }; });
    const values = blocks.length >= 2 && blocks.every(b => /^[^\d]{0,2}\d[\d.,]*\s*[%xkKmMbB+]?$/.test(b.title));
    const layout = cover ? 'hero' : last ? 'closing' : values ? 'metrics' : blocks.length > 5 ? 'cards' : rotation[i % rotation.length];
    return makeSlide({ title: heading, layout, surface: cover || last ? 'ink' : 'paper', subtitle: cover || last ? lines.join(' ') : '', blocks: cover || last ? [] : blocks, notes: part });
  });
  return normalizeDeck({ schema: SCHEMA, title: title || slides[0].title, theme, slides });
}
