// Layout, content and evidence checks. Each issue names the slide, what is wrong and how to fix it.
import { scene, LAYOUT_INFO, parseNumber } from './layouts.mjs';
import { SIZES, contrast } from './themes.mjs';
const words = s => String(s || '').split(/\s+/).filter(Boolean).length;
const short = s => { const v = String(s).replace(/\s+/g, ' '); return v.length > 38 ? v.slice(0, 38) + '…' : v; };
/** Figures a reader would expect a source for. Small counts and years in labels are not claims. */
export const figures = s => String(s || '').match(/(?:[$€£₹]\s?\d[\d.,]*\s?(?:k|m|bn|b|million|billion|trillion)?|\d[\d.,]*\s?(?:%|percent|x\b|times\b|million|billion|trillion|bn\b)|\d{1,3}(?:,\d{3})+)/gi) || [];

export function reviewSlide(slide, deck = {}) {
  const W = (SIZES[deck.size] || SIZES['16:9']).w, out = [], add = (type, level, message, fix) => out.push({ type, level, message, ...(fix ? { fix } : {}) });
  const info = LAYOUT_INFO[slide.layout] || LAYOUT_INFO.cards, nodes = scene(slide, deck), texts = nodes.filter(n => n.kind === 'text' && n.role !== 'ornament');
  for (const n of nodes) {
    const x2 = n.kind === 'line' ? Math.max(n.x, n.x2) : n.x + n.w, y2 = n.kind === 'line' ? Math.max(n.y, n.y2) : n.y + n.h;
    if (n.x < -1 || n.y < -1 || x2 > W + 1 || y2 > 721) { add('canvas', 'error', `${n.kind === 'text' ? `“${short(n.text)}”` : 'A shape'} extends past the slide edge.`); break; }
  }
  for (const n of texts) {
    if (n.overflow) add('overflow', 'error', `Text does not fit: “${short(n.text)}”`, 'Shorten it, or choose a layout with more room.');
    else if (!['source', 'eyebrow'].includes(n.role) && n.size < 15) add('small', n.size < 14 ? 'error' : 'info', `Small text: “${short(n.text)}”`, 'Shorten the text around it.');
    const need = n.size >= 24 || n.bold && n.size >= 18.6 ? 3 : 4.5;
    if (contrast(n.color, n.on) < need) add('contrast', 'error', `Low contrast: “${short(n.text)}”`, slide.surface === 'photo' ? 'Increase background darkness.' : 'Choose another accent colour or surface.');
  }
  const box = n => { const y = n.valign === 'middle' ? n.y + (n.h - n.used) / 2 : n.valign === 'bottom' ? n.y + n.h - n.used : n.y, x = n.align === 'center' ? n.x + (n.w - n.widest) / 2 : n.align === 'right' ? n.x + n.w - n.widest : n.x; return [x, y, x + n.widest, y + n.used]; };
  outer: for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
    const a = box(texts[i]), b = box(texts[j]);
    if (Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 2 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 3) { add('overlap', 'error', `“${short(texts[i].text)}” overlaps “${short(texts[j].text)}”`, 'Shorten either text.'); break outer; }
  }
  const filled = (slide.blocks || []).filter(b => b.title || b.body || b.value).length;
  if (filled > info.max && info.max) add('hidden', 'error', `${info.name} shows ${info.max} item${info.max === 1 ? '' : 's'}; ${filled - info.max} not visible.`, 'Move the extra items to another slide or change layout.');
  else if (filled && !info.max) add('hidden', 'error', `${info.name} does not show content items.`, 'Change the layout or remove the items.');
  if (filled < info.min) add('sparse', 'warning', `${info.name} works best with at least ${info.min} item${info.min === 1 ? '' : 's'}.`, 'Add content or choose another layout.');
  const total = words(slide.title) + words(slide.subtitle) + words(slide.takeaway) + (slide.blocks || []).reduce((a, b) => a + words(b.title) + words(b.body), 0);
  if (total > 110) add('crowded', 'warning', `${total} words on one slide.`, 'Move detail into speaker notes or split the slide.');
  if (slide.layout === 'chart' && slide.blocks.some(b => !Number.isFinite(parseNumber(b.value ?? b.body)))) add('chart', 'error', 'A bar has no number.', 'Give every item a value.');
  if (slide.background && slide.surface !== 'photo' && ['hero', 'feature', 'editorial', 'quote', 'casestudy', 'closing'].includes(slide.layout) && !slide.alt) add('alt', 'info', 'The image has no description.', 'Add alt text in Design.');
  const claims = figures([slide.title, slide.subtitle, slide.takeaway, ...(slide.blocks || []).flatMap(b => [b.value, b.title, b.body])].join(' \n '));
  if (claims.length && !slide.sources?.length) add('source', 'warning', `No source for ${claims.slice(0, 2).map(c => `“${c.trim()}”`).join(', ')}.`, 'Add a source, or remove the figure.');
  return out;
}
export function reviewDeck(deck) {
  const out = deck.slides.flatMap((s, i) => reviewSlide(s, deck).map(x => ({ ...x, slide: i })));
  deck.slides.forEach((s, i) => { if (i && s.layout === deck.slides[i - 1].layout) out.push({ slide: i, type: 'repeat', level: 'info', message: 'Same layout as the previous slide.', fix: 'Try another layout for variety.' }); });
  const rank = { error: 0, warning: 1, info: 2 };
  return out.sort((a, b) => rank[a.level] - rank[b.level] || a.slide - b.slide);
}
