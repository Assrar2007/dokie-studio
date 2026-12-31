// Slide composition. Every layout works from the measured height of the text above it, inside one
// 72px safe margin, so edits reflow instead of colliding. Output is a flat list of drawing nodes.
import { SIZES, resolveTheme, mix, readable, inkOn, solid } from './themes.mjs';
import { fit, fitAll } from './text.mjs';
import { artwork, MOTIFS } from './art.mjs';

export const LAYOUT_INFO = {
  hero: { name: 'Title', max: 0, min: 0, use: 'opening slide' },
  editorial: { name: 'Editorial story', max: 4, min: 1, use: 'one idea told through a lead statement and supporting notes' },
  feature: { name: 'Image-led feature', max: 3, min: 0, use: 'a single striking point carried by an image' },
  cards: { name: 'Key points', max: 6, min: 2, use: 'parallel points with no order' },
  split: { name: 'Main idea + support', max: 5, min: 2, use: 'one main idea and the reasons behind it' },
  comparison: { name: 'Comparison', max: 3, min: 2, use: 'two or three options side by side, one body line per point' },
  flow: { name: 'Process', max: 5, min: 2, use: 'ordered steps' },
  timeline: { name: 'Timeline', max: 6, min: 3, use: 'dated events; label holds the date' },
  roadmap: { name: 'Roadmap', max: 5, min: 3, use: 'future phases; label holds the period' },
  metrics: { name: 'Metrics', max: 4, min: 2, use: 'numbers from the source; value holds the figure' },
  chart: { name: 'Bar chart', max: 7, min: 2, use: 'comparable numbers in one unit; value holds the figure' },
  network: { name: 'Network', max: 7, min: 3, use: 'a central idea (first block) and what connects to it' },
  casestudy: { name: 'Case study', max: 4, min: 3, use: 'a real example: context, action, result' },
  quote: { name: 'Quote', max: 1, min: 1, use: 'a quotation from the source; title holds the speaker' },
  quiz: { name: 'Quiz', max: 3, min: 1, use: 'questions with hidden answers' },
  goals: { name: 'Index grid', max: 17, min: 4, use: 'a long list of short names' },
  closing: { name: 'Closing', max: 3, min: 0, use: 'final message and next steps' }
};
const M = 72, H = 720;
const AUTO = { hero: 'tiles', closing: 'strata', quote: 'orbits', editorial: 'facets', feature: 'strata', casestudy: 'columns' };

/** Lays out a slide, tightening the whole type scale together only when something would not fit. */
export function scene(slide, deck = 'forest') {
  let nodes;
  for (const density of [1, .93, .86, .79, .72]) { nodes = compose(slide, deck, density); if (!nodes.some(n => n.overflow)) break; }
  return nodes;
}
function compose(slide, deck, density) {
  const t = resolveTheme(deck), W = (SIZES[deck?.size] || SIZES['16:9']).w, n = [], scale = (slide.fontScale || 1) * density, inner = W - 2 * M;
  const photo = slide.surface === 'photo' && slide.background, overlay = slide.overlay ?? .62;
  const deep = mix(t.panel, '#000000', .55);
  // For photos, contrast is judged against the brightest pixel the overlay can leave behind.
  const bg = photo ? mix('#FFFFFF', deep, overlay) : slide.surface === 'ink' ? t.panel : slide.surface === 'accent' ? solid(t.accent, t.ink) : t.paper;
  const dark = photo || inkOn(bg, t.ink) === '#FFFFFF', ink = dark ? '#FFFFFF' : t.ink;
  const soft = photo ? '#FFFFFF' : readable(mix(ink, bg, .3), bg, 5), accentText = photo ? '#FFFFFF' : readable(slide.surface === 'accent' ? ink : t.accent, bg);
  const mark = slide.surface === 'accent' ? ink : t.accent, rule = photo ? '#FFFFFF' : mix(bg, ink, .2), tintBg = photo ? deep : slide.surface === 'accent' ? mix(bg, dark ? '#000000' : '#FFFFFF', dark ? .16 : .3) : mix(bg, dark ? '#FFFFFF' : t.panel, dark ? .09 : .06);
  const blocks = (slide.blocks || []).slice(0, LAYOUT_INFO[slide.layout]?.max || 0), B = (i, k) => `blocks.${i}.${k}`;
  const colors = [t.accent, t.secondary, t.tertiary];

  const rect = (x, y, w, h, fill, o = {}) => n.push({ kind: 'rect', x, y, w, h, fill, opacity: 1, ...o });
  const line = (x, y, x2, y2, color = rule, width = 1.5) => n.push({ kind: 'line', x, y, x2, y2, color, width });
  const dot = (cx, cy, d, fill) => n.push({ kind: 'ellipse', x: cx - d / 2, y: cy - d / 2, w: d, h: d, fill, opacity: 1 });
  /** Adds fitted text and returns its measured height. */
  const text = (value, x, y, w, h, o = {}) => {
    const s = { size: 20, min: 15, lh: 1.35, bold: false, color: ink, on: bg, ...o }, font = s.head ? t.head : t.body;
    if (!String(value ?? '').trim() || w <= 0 || h <= 0) return 0;
    const lh = s.head ? 1.12 : s.lh, m = fit(value, w, h, { font, bold: s.bold, track: s.track || 0, lh, size: s.fixed || Math.max(s.min, Math.round(s.size * scale)), min: Math.min(s.fixed || 99, s.min), maxLines: s.maxLines });
    n.push({ kind: 'text', text: String(value), x, y, w, h, font, size: m.size, lh, bold: s.bold, color: s.color, align: s.align, valign: s.valign, track: s.track, role: s.role || (s.edit === 'eyebrow' ? 'eyebrow' : ''), edit: s.edit, on: s.on, used: m.height, widest: m.widest, overflow: m.overflow });
    return m.height;
  };
  const same = (key, w, h, o) => fitAll(blocks.map(b => b[key]).filter(Boolean), w, h, { font: o.head ? t.head : t.body, lh: o.head ? 1.12 : 1.35, min: 15, ...o, size: Math.round(o.size * scale) });
  const heightOf = (value, w, size, o = {}) => value ? fit(value, w, 9999, { font: o.head ? t.head : t.body, bold: o.bold, lh: o.head ? 1.12 : 1.35, size: Math.max(15, size), min: 15 }).height : 0;
  const visual = (x, y, w, h) => {
    if (slide.background) n.push({ kind: 'image', src: slide.background, alt: slide.alt || '', x, y, w, h });
    else n.push(...artwork(w > h * 4 && slide.art === 'orbits' ? 'strata' : MOTIFS[slide.art] ? slide.art : AUTO[slide.layout] || 'tiles', slide.id, x, y, w, h, t));
  };
  const heading = (x = M, w = inner, o = {}) => {
    let y = o.y ?? 60;
    if (slide.eyebrow) y += text(slide.eyebrow, x, y, w, 24, { size: 15, min: 14, bold: true, color: o.accent || accentText, on: o.on || bg, track: .6, edit: 'eyebrow', maxLines: 1 }) + 10;
    y += text(slide.title, x, y, w, o.h || 104, { size: o.size || 42, min: 28, bold: true, head: true, role: 'title', edit: 'title', color: o.color || ink, on: o.on || bg });
    if (slide.subtitle) y += 12 + text(slide.subtitle, x, y + 12, Math.min(w, 940), 62, { size: 21, min: 17, color: o.soft || soft, on: o.on || bg, edit: 'subtitle' });
    return y;
  };
  const footer = (x = M, w = inner) => {
    let bottom = 656;
    if (slide.sources?.length) { text((slide.sources.length > 1 ? 'Sources: ' : 'Source: ') + slide.sources.join(' · '), x, 678, w, 20, { size: 13, min: 13, color: soft, role: 'source', maxLines: 1, lh: 1.3 }); }
    if (slide.takeaway) {
      const h = Math.min(56, heightOf(slide.takeaway, w - 24, Math.round(20 * scale), { bold: true }));
      rect(x, 656 - h, 5, h, mark); text(slide.takeaway, x + 24, 656 - h, w - 24, h + 2, { size: 20, min: 16, bold: true, edit: 'takeaway' }); bottom = 656 - h - 28;
    }
    return bottom;
  };

  rect(0, 0, W, H, bg, { base: true });
  if (photo) { n.push({ kind: 'image', src: slide.background, alt: slide.alt || '', x: 0, y: 0, w: W, h: H }); rect(0, 0, W, H, deep, { opacity: overlay, base: true }); }

  const L = {
    hero() {
      const wide = photo ? inner : Math.round(W * .58) - M - 40;
      if (!photo) visual(Math.round(W * .58), 0, W - Math.round(W * .58), H);
      const size = Math.round((photo ? 76 : 64) * scale), th = Math.min(330, fit(slide.title, wide, 330, { font: t.head, bold: true, lh: 1.12, size, min: 34 }).height);
      const sh = slide.subtitle ? Math.min(118, heightOf(slide.subtitle, wide, Math.round(25 * scale))) : 0;
      let y = Math.max(120, (H - th - (sh ? sh + 28 : 0)) / 2 - 8);
      if (slide.eyebrow) text(slide.eyebrow, M, y - 44, wide, 26, { size: 17, min: 14, bold: true, color: accentText, track: .8, edit: 'eyebrow', maxLines: 1 });
      text(slide.title, M, y, wide, th + 2, { size: photo ? 76 : 64, min: 34, bold: true, head: true, role: 'title', edit: 'title' });
      if (sh) text(slide.subtitle, M, y + th + 28, wide, sh + 2, { size: 25, min: 18, color: soft, edit: 'subtitle' });
      if (slide.takeaway) text(slide.takeaway, M, 622, wide, 50, { size: 19, min: 15, bold: true, color: accentText, edit: 'takeaway', valign: 'bottom' });
    },
    closing() {
      const steps = blocks.length, art = photo ? 0 : 148;
      if (art) visual(0, H - art, W, art);
      const lw = steps ? Math.round(inner * .54) : Math.min(inner, 980), limit = H - art - 56;
      const th = Math.min(260, fit(slide.title, lw, 260, { font: t.head, bold: true, lh: 1.12, size: Math.round(58 * scale), min: 32 }).height);
      const sh = slide.subtitle ? Math.min(96, heightOf(slide.subtitle, lw, Math.round(23 * scale))) : 0, kh = slide.takeaway ? 60 : 0;
      let y = Math.max(76, (limit + 40 - th - (sh ? sh + 22 : 0) - (kh ? kh + 26 : 0)) / 2);
      if (slide.eyebrow) text(slide.eyebrow, M, y - 36, lw, 24, { size: 16, min: 14, bold: true, color: accentText, edit: 'eyebrow', maxLines: 1 });
      text(slide.title, M, y, lw, th + 2, { size: 58, min: 32, bold: true, head: true, role: 'title', edit: 'title' }); y += th;
      if (sh) { text(slide.subtitle, M, y + 22, lw, sh + 2, { size: 23, min: 17, color: soft, edit: 'subtitle' }); y += sh + 22; }
      if (kh) text(slide.takeaway, M, y + 26, lw, kh, { size: 20, min: 16, bold: true, color: accentText, edit: 'takeaway' });
      const x = M + lw + 64, w = W - M - x, rh = Math.min(140, (limit - 76) / Math.max(1, steps)), top = 76 + (limit - 76 - rh * steps) / 2;
      const ts = same('title', w - 20, 34, { size: 26, bold: true }), bs = same('body', w - 20, rh - 66, { size: 20 });
      blocks.forEach((b, i) => { const Y = top + i * rh; rect(x, Y + 6, 4, rh - 30, mark); text(b.title, x + 24, Y, w - 24, 36, { fixed: ts, bold: true, edit: B(i, 'title') }); text(b.body, x + 24, Y + 40, w - 24, rh - 60, { fixed: bs, color: soft, edit: B(i, 'body') }); });
    },
    editorial() {
      const vw = photo ? 0 : Math.round(W * .34), x = photo ? M : vw + 64, w = W - M - x;
      if (vw) visual(0, 0, vw, H);
      const y = heading(x, w, { size: 40, h: 140 }) + 34, bottom = footer(x, w), lead = blocks[0], rest = blocks.slice(1);
      if (!lead) return;
      const leadText = lead.body || lead.title, restH = rest.length ? Math.min(170, (bottom - y) * .5) : 0;
      let ly = y;
      if (lead.body && lead.title) ly += text(lead.title, x, ly, w, 30, { size: 19, min: 16, bold: true, color: accentText, edit: B(0, 'title') }) + 8;
      text(leadText, x, ly, w, bottom - restH - ly - (rest.length ? 26 : 0), { size: 36, min: 19, lh: 1.35, edit: B(0, lead.body ? 'body' : 'title') });
      const gap = 32, cw = (w - gap * (rest.length - 1)) / Math.max(1, rest.length), ry = bottom - restH;
      const ts = fitAll(rest.map(b => b.title), cw, 54, { font: t.body, bold: true, size: Math.round(23 * scale), min: 15, lh: 1.35 }), th = Math.max(0, ...rest.map(b => heightOf(b.title, cw, ts, { bold: true })));
      rest.forEach((b, i) => { const X = x + i * (cw + gap); line(X, ry, X + cw, ry, rule, 1.5); text(b.title, X, ry + 14, cw, th + 2, { fixed: ts, bold: true, edit: B(i + 1, 'title') }); text(b.body, X, ry + 20 + th, cw, restH - th - 20, { size: 20, min: 15, color: soft, edit: B(i + 1, 'body') }); });
    },
    feature() {
      if (photo) { const h = Math.min(190, fit(slide.title, inner * .8, 190, { font: t.head, bold: true, lh: 1.12, size: Math.round(60 * scale), min: 32 }).height), bottom = footer(), sub = slide.subtitle ? 70 : 0, y = bottom - h - sub - (blocks.length ? 110 : 0);
        if (slide.eyebrow) text(slide.eyebrow, M, y - 40, inner, 26, { size: 16, min: 14, bold: true, edit: 'eyebrow' });
        text(slide.title, M, y, inner * .8, h + 2, { size: 60, min: 32, bold: true, head: true, role: 'title', edit: 'title' });
        if (sub) text(slide.subtitle, M, y + h + 14, inner * .75, 58, { size: 22, min: 17, edit: 'subtitle' });
        return points(M, y + h + sub + 18, inner, 90); }
      const vh = blocks.length > 2 ? 306 : 372; visual(0, 0, W, vh);
      const lw = blocks.length ? Math.round(inner * .46) : inner, bottom = footer();
      let y = vh + 34;
      if (slide.eyebrow) y += text(slide.eyebrow, M, y, lw, 24, { size: 15, min: 14, bold: true, color: accentText, edit: 'eyebrow', maxLines: 1 }) + 6;
      const sub = slide.subtitle ? 58 : 0;
      y += text(slide.title, M, y, lw, bottom - y - (sub ? sub + 10 : 0), { size: 38, min: 26, bold: true, head: true, role: 'title', edit: 'title' });
      if (sub) text(slide.subtitle, M, y + 10, lw, bottom - y - 8, { size: 19, min: 16, color: soft, edit: 'subtitle' });
      if (blocks.length) { const x = M + lw + 56, w = W - M - x, rh = (bottom - vh - 34) / blocks.length, ts = same('title', w, 32, { size: 24, bold: true });
        blocks.forEach((b, i) => { const Y = vh + 34 + i * rh; if (i) line(x, Y - 6, x + w, Y - 6); const h = text(b.title, x, Y + 2, w, 34, { fixed: ts, bold: true, edit: B(i, 'title') }); text(b.body, x, Y + h + 4, w, rh - h - 14, { size: 21, min: 15, color: soft, edit: B(i, 'body') }); }); }
    },
    cards() { const y = heading() + 40, bottom = footer(); points(M, y, inner, bottom - y); },
    split() {
      const y = heading() + 34, bottom = footer(), h = bottom - y, [first, ...rest] = blocks; if (!first) return;
      const lw = rest.length ? Math.round(inner * .4) : inner, pbg = slide.surface === 'ink' || photo ? solid(t.accent, t.ink) : t.panel, pi = inkOn(pbg, t.ink);
      rect(M, y, lw, h, pbg);
      const th = text(first.title, M + 32, y + 30, lw - 64, h * .5, { size: 42, min: 20, bold: true, head: true, color: pi, on: pbg, edit: B(0, 'title') });
      text(first.body, M + 32, y + 46 + th, lw - 64, h - th - 72, { size: 25, min: 16, color: pi, on: pbg, edit: B(0, 'body') });
      const x = M + lw + 48, w = W - M - x, rh = h / Math.max(1, rest.length), ts = fitAll(rest.map(b => b.title), w, 32, { font: t.body, bold: true, size: Math.round(27 * scale), min: 16, lh: 1.35 }), bs = fitAll(rest.map(b => b.body), w, rh - 62, { font: t.body, size: Math.round(22 * scale), min: 15, lh: 1.35 });
      rest.forEach((b, i) => { const th2 = heightOf(b.title, w, ts, { bold: true }), bh = Math.min(rh - th2 - 20, heightOf(b.body, w, bs)), Y = y + i * rh + (rh - th2 - bh - 4) / 2; if (i) line(x, y + i * rh, x + w, y + i * rh); text(b.title, x, Y, w, th2 + 2, { fixed: ts, bold: true, edit: B(i + 1, 'title') }); text(b.body, x, Y + th2 + 4, w, bh + 2, { fixed: bs, color: soft, edit: B(i + 1, 'body') }); });
    },
    comparison() {
      const y = heading() + 34, bottom = footer(), h = bottom - y, c = blocks.length, gap = 24, w = (inner - gap * (c - 1)) / Math.max(1, c), ts = same('title', w - 56, 42, { size: 31, bold: true, head: true });
      blocks.forEach((b, i) => {
        const X = M + i * (w + gap), hot = i === c - 1, fill = hot ? (slide.surface === 'ink' || photo ? solid(t.accent, t.ink) : t.panel) : tintBg, fi = hot ? inkOn(fill, t.ink) : ink;
        rect(X, y, w, h, fill); if (!hot) rect(X, y, w, 4, rule);
        const top = y + 26; let ly = top + text(b.title, X + 28, top, w - 56, 46, { fixed: ts, bold: true, head: true, color: fi, on: fill, edit: B(i, 'title') }) + 18;
        const items = String(b.body || '').split('\n').filter(x => x.trim()).slice(0, 6), rh = Math.min(110, (y + h - 18 - ly) / Math.max(1, items.length)), rows = Math.max(...blocks.map(q => String(q.body || '').split('\n').filter(x => x.trim()).length)), eh = Math.min(110, (y + h - 18 - ly) / Math.max(1, Math.min(6, rows)));
        const is = fitAll(blocks.flatMap(q => String(q.body || '').split('\n')), w - 56, Math.min(rh, eh) - 16, { font: t.body, size: Math.round(24 * scale), min: 15, lh: 1.35 });
        items.forEach((v, j) => { const Y = ly + j * eh; line(X + 28, Y, X + w - 28, Y, mix(fill, fi, .24), 1); text(v, X + 28, Y + 4, w - 56, eh - 8, { valign: 'middle', fixed: is, color: fi, on: fill, edit: items.length === 1 ? B(i, 'body') : undefined }); });
      });
    },
    flow() {
      const y = heading() + 44, bottom = footer(), c = blocks.length, gap = 6, w = (inner - gap * (c - 1)) / Math.max(1, c), ah = 108, tip = 30;
      const inset = 34, body = w - inset - 14, bs = same('body', body, bottom - y - ah - 34, { size: c > 4 ? 21 : 24 }), ts = same('title', w - inset - tip - 6, ah - 12, { size: 27, bold: true, min: 15 });
      const bh = Math.max(0, ...blocks.map(b => heightOf(b.body, body, bs))), Y = y + Math.max(0, (bottom - y - ah - 30 - bh) * .36);
      blocks.forEach((b, i) => {
        const X = M + i * (w + gap), raw = photo || slide.surface === 'ink' ? mix(t.accent, t.panel, .5 * (1 - (i + 1) / c)) : mix(t.panel, slide.surface === 'accent' ? bg : t.accent, c > 1 ? i / (c - 1) * (slide.surface === 'accent' ? .5 : .9) : 0), fill = solid(raw, t.ink), fi = inkOn(fill, t.ink);
        n.push({ kind: 'path', x: X, y: Y, w, h: ah, opacity: 1, fill, d: [['M', 0, 0], ['L', w - tip, 0], ['L', w, ah / 2], ['L', w - tip, ah], ['L', 0, ah], ...(i ? [['L', tip, ah / 2]] : []), ['Z']] });
        text(b.title, X + inset, Y + 6, w - inset - tip - 6, ah - 12, { fixed: ts, bold: true, color: fi, on: fill, valign: 'middle', edit: B(i, 'title') });
        line(X + inset - 14, Y + ah + 26, X + inset - 14, Y + ah + 30 + bh, i === c - 1 ? mark : rule, 2);
        text(b.body, X + inset, Y + ah + 24, body, bh + 6, { fixed: bs, color: ink, edit: B(i, 'body') });
      });
    },
    timeline() {
      const y = heading() + 24, bottom = footer(), c = blocks.length, mid = Math.round((y + bottom) / 2), step = inner / Math.max(1, c), w = Math.min(330, step * (c > 3 ? 1.72 : .92)), room = mid - y - 30;
      line(M, mid, W - M, mid, photo ? '#FFFFFF' : mix(bg, ink, .35), 3);
      const tight = Math.min(w - 18, step - 28), ts = same('title', tight, 58, { size: 24, bold: true }), bs = same('body', tight, room - 100, { size: 20 });
      blocks.forEach((b, i) => {
        const cx = M + step * i + 10, up = c > 3 ? i % 2 === 0 : false, X = cx + 18, tw = Math.min(w - 18, W - M - X);
        const lh = b.label ? 34 : 0, th = heightOf(b.title, tw, ts, { bold: true }), bh = Math.min(Math.max(0, room - lh - th - 6), heightOf(b.body, tw, bs)), total = lh + th + 4 + bh, Y = up ? mid - 26 - total : mid + 26;
        line(cx, up ? Y + 4 : mid, cx, up ? mid : Y + total - 4, rule, 2); dot(cx, mid, 20, colors[i % 3] === bg ? ink : i === c - 1 ? mark : ink); dot(cx, mid, 9, bg);
        if (lh) text(b.label, X, Y, tw, 34, { size: 26, min: 17, bold: true, head: true, color: accentText, edit: B(i, 'label'), maxLines: 1 });
        text(b.title, X, Y + lh, tw, th + 2, { fixed: ts, bold: true, edit: B(i, 'title') }); text(b.body, X, Y + lh + th + 4, tw, bh + 2, { fixed: bs, color: soft, edit: B(i, 'body') });
      });
    },
    roadmap() {
      const y = heading() + 30, bottom = footer(), c = blocks.length, gap = 10, w = (inner - gap * (c - 1)) / Math.max(1, c), full = bottom - y, low = full * .6, pad = 20;
      const ts = same('title', w - pad * 2, 60, { size: 27, bold: true }), bs = same('body', w - pad * 2, low - 122, { size: 22 });
      blocks.forEach((b, i) => {
        const p = c > 1 ? i / (c - 1) : 1, h = low + (full - low) * p, X = M + i * (w + gap), Y = bottom - h, last = i === c - 1, fill = last ? (slide.surface === 'accent' ? t.panel : solid(t.accent, t.ink)) : photo || dark ? mix(t.panel, '#FFFFFF', .08 + .1 * p) : mix(t.paper, t.panel, .07 + .2 * p), fi = inkOn(fill, t.ink);
        rect(X, Y, w, h, fill); let ty = Y + 18;
        if (b.label) ty += text(b.label, X + pad, ty, w - pad * 2, 24, { size: 18, min: 14, bold: true, color: readable(mix(fi, fill, .2), fill, 4.6), on: fill, edit: B(i, 'label'), maxLines: 1 }) + 6;
        ty += text(b.title, X + pad, ty, w - pad * 2, 62, { fixed: ts, bold: true, color: fi, on: fill, edit: B(i, 'title') }) + 8;
        text(b.body, X + pad, ty, w - pad * 2, bottom - ty - 12, { fixed: bs, color: fi, on: fill, edit: B(i, 'body') });
      });
    },
    metrics() {
      const y = heading() + 40, bottom = footer(), h = bottom - y, [first, ...rest] = blocks; if (!first) return;
      const V = b => b.value || b.title, D = b => b.value ? b.title : b.body, vk = b => b.value ? 'value' : 'title', dk = b => b.value ? 'title' : 'body', lw = Math.round(inner * (rest.length ? .46 : 1)), pbg = slide.surface === 'ink' || photo ? solid(t.accent, t.ink) : t.panel, pi = inkOn(pbg, t.ink);
      rect(M, y, lw, h, pbg);
      const extra = first.value ? first.body : '', dh = Math.min(h * .3, heightOf(D(first), lw - 72, Math.round(25 * scale), { bold: true })), eh = extra ? Math.min(70, heightOf(extra, lw - 72, Math.round(18 * scale))) : 0;
      text(V(first), M + 36, y + 20, lw - 72, h - dh - eh - 66, { size: 150, min: 44, bold: true, head: true, color: slide.surface === 'ink' || photo ? pi : readable(t.accent, pbg, 3), on: pbg, valign: 'middle', edit: B(0, vk(first)), maxLines: 1 });
      text(D(first), M + 36, y + h - dh - eh - 34, lw - 72, dh + 2, { size: 25, min: 17, bold: true, color: pi, on: pbg, edit: B(0, dk(first)) });
      if (eh) text(extra, M + 36, y + h - eh - 28, lw - 72, eh + 2, { size: 18, min: 15, color: pi, on: pbg, edit: B(0, 'body') });
      const x = M + lw + 48, w = W - M - x, rh = h / Math.max(1, rest.length), vw = Math.round(w * .38), vs = fitAll(rest.map(V), vw, rh - 24, { font: t.head, bold: true, size: Math.round(60 * scale), min: 28, lh: 1.12, maxLines: 1 });
      rest.forEach((b, i) => { const Y = y + i * rh, tx = x + vw + 20, tw = w - vw - 20, note = b.value ? b.body : ''; line(x, Y, x + w, Y); text(V(b), x, Y + 10, vw, rh - 20, { fixed: vs, bold: true, head: true, valign: 'middle', edit: B(i + 1, vk(b)), maxLines: 1 });
        const a = Math.min(rh * .5, heightOf(D(b), tw, Math.round(23 * scale), { bold: !!note })), e = note ? Math.min(rh - a - 22, heightOf(note, tw, Math.round(17 * scale))) : 0, Y2 = Y + (rh - a - e) / 2; text(D(b), tx, note ? Y2 : Y + 8, tw, note ? a + 2 : rh - 16, { size: 23, min: 15, valign: note ? 'top' : 'middle', bold: !!note, edit: B(i + 1, dk(b)) }); if (e) text(note, tx, Y2 + a + 2, tw, e + 2, { size: 17, min: 15, color: soft, edit: B(i + 1, 'body') }); });
      if (rest.length) line(x, y + h, x + w, y + h);
    },
    chart() {
      const y = heading() + 36, bottom = footer(), c = blocks.length, h = bottom - y, rh = Math.min(86, h / Math.max(1, c)), top = y + (h - rh * c) / 2;
      const vals = blocks.map(b => parseNumber(b.value ?? b.body)), max = Math.max(...vals.map(v => Math.abs(v) || 0), 1e-9), lw = Math.round(inner * .27), bw = inner - lw - 24 - 120, peak = vals.indexOf(Math.max(...vals.map(v => v || 0))), ts = same('title', lw, rh - 16, { size: 23 });
      line(M + lw + 24, top, M + lw + 24, top + rh * c, photo ? '#FFFFFF' : mix(bg, ink, .4), 2);
      blocks.forEach((b, i) => { const Y = top + i * rh, len = Math.max(3, bw * (Math.abs(vals[i]) || 0) / max), hot = i === peak; text(b.title, M, Y + 4, lw, rh - 8, { fixed: ts, align: 'right', valign: 'middle', bold: hot, edit: B(i, 'title') });
        rect(M + lw + 26, Y + rh * .2, len, rh * .6, hot ? mark : photo ? '#FFFFFF' : mix(bg, dark ? '#FFFFFF' : t.panel, .34)); text(b.value ?? b.body, M + lw + 40 + len, Y + 4, 106, rh - 8, { size: 24, min: 16, bold: true, valign: 'middle', edit: B(i, b.value != null ? 'value' : 'body'), maxLines: 1 }); });
    },
    network() {
      const y = heading() + 20, bottom = footer(), items = blocks.length > 2 ? blocks.slice(1) : blocks, hub = blocks.length > 2 ? blocks[0] : null, cx = W / 2, cy = (y + bottom) / 2, D = Math.min(264, bottom - y - 8);
      const left = items.filter((_, i) => i % 2 === 0), right = items.filter((_, i) => i % 2), hubBg = slide.surface === 'ink' || photo ? solid(t.accent, t.ink) : t.panel, hubInk = inkOn(hubBg, t.ink), side = (inner - D) / 2 - 78, off = hub ? 1 : 0;
      const rhMin = (bottom - y) / Math.max(left.length, right.length, 1), ts = fitAll(items.map(b => b.title), side, 32, { font: t.body, bold: true, size: Math.round(27 * scale), min: 16, lh: 1.35 }), bs = fitAll(items.map(b => b.body), side, rhMin - 54, { font: t.body, size: Math.round(21 * scale), min: 15, lh: 1.35 });
      const place = (list, sign) => list.map((b, i) => { const rh = (bottom - y) / list.length, my = y + rh * (i + .5), ex = cx + sign * (D / 2 + 58); return { b, k: items.indexOf(b), my, ex, rh, sign }; });
      const all = [...place(left, -1), ...place(right, 1)];
      all.forEach(p => line(cx, cy, p.ex, p.my, photo ? '#FFFFFF' : mix(bg, ink, .32), 2));
      dot(cx, cy, D, hubBg); if (hub) { const tw = D * .74, th = heightOf(hub.title, tw, Math.round(24 * scale), { head: true, bold: true }), bh = hub.body ? Math.min(D * .34, heightOf(hub.body, tw, 16)) : 0, Y = cy - (Math.min(th, D * .5) + bh) / 2; const used = text(hub.title, cx - tw / 2, Y, tw, Math.min(th, D * .5) + 2, { size: 24, min: 17, bold: true, head: true, color: hubInk, on: hubBg, align: 'center', edit: B(0, 'title') }); text(hub.body, cx - tw / 2, Y + used + 6, tw, bh + 2, { size: 16, min: 15, color: hubInk, on: hubBg, align: 'center', edit: B(0, 'body') }); }
      all.forEach(p => { const th = heightOf(p.b.title, side, ts, { bold: true }), bh = Math.min(p.rh - th - 12, heightOf(p.b.body, side, bs)), Y = p.my - (th + bh) / 2, X = p.sign < 0 ? p.ex - 16 - side : p.ex + 16, align = p.sign < 0 ? 'right' : 'left'; dot(p.ex, p.my, 16, mark); text(p.b.title, X, Y, side, th + 2, { fixed: ts, bold: true, align, edit: B(p.k + off, 'title') }); text(p.b.body, X, Y + th, side, bh + 2, { fixed: bs, color: soft, align, edit: B(p.k + off, 'body') }); });
    },
    casestudy() {
      const vw = Math.round(W * .36), pbg = photo ? deep : slide.surface === 'ink' ? mix(t.panel, '#000000', .3) : t.panel, pi = '#FFFFFF', vh = photo ? 0 : 268;
      rect(0, 0, vw, H, pbg); if (vh) visual(0, 0, vw, vh);
      const px = M * .7, pw = vw - px * 2; let y = vh + (vh ? 32 : 96);
      if (slide.eyebrow) y += text(slide.eyebrow, px, y, pw, 24, { size: 15, min: 14, bold: true, color: readable(t.accent, pbg), on: pbg, edit: 'eyebrow', maxLines: 1 }) + 8;
      y += text(slide.title, px, y, pw, 200, { size: 36, min: 24, bold: true, head: true, color: pi, on: pbg, role: 'title', edit: 'title' }) + 14;
      text(slide.subtitle, px, y, pw, 690 - y, { size: 19, min: 15, color: pi, on: pbg, edit: 'subtitle' });
      const x = vw + 56, w = W - M - x, bottom = footer(x, w), top = 60, rh = (bottom - top) / Math.max(1, blocks.length), lw = 128;
      const ts = same('title', w - lw - 20, 60, { size: 29, bold: true }), bs = same('body', w - lw - 20, rh - 76, { size: 22 }), fallback = ['Context', 'Action', 'Result', 'Next'];
      blocks.forEach((b, i) => { const Y = top + i * rh; if (i) line(x, Y, x + w, Y); text(b.label || fallback[i], x, Y + 22, lw, 30, { size: 21, min: 15, bold: true, color: accentText, edit: B(i, 'label') }); const th = text(b.title, x + lw + 20, Y + 18, w - lw - 20, 64, { fixed: ts, bold: true, edit: B(i, 'title') }); text(b.body, x + lw + 20, Y + 24 + th, w - lw - 20, rh - th - 34, { fixed: bs, color: soft, edit: B(i, 'body') }); });
    },
    quote() {
      const b = blocks[0] || {}, vw = photo ? 0 : Math.round(W * .28), w = W - vw - M * 2 - (vw ? 8 : 0), said = b.body || b.title, who = b.body ? b.title : '';
      if (vw) visual(W - vw, 0, vw, H);
      if (slide.eyebrow) text(slide.eyebrow, M, 60, w, 24, { size: 15, min: 14, bold: true, color: accentText, edit: 'eyebrow', maxLines: 1 });
      const titleH = text(slide.title, M, slide.eyebrow ? 92 : 60, w, 66, { size: 24, min: 18, bold: true, color: soft, role: 'title', edit: 'title' }), bottom = footer(M, w), top = (slide.eyebrow ? 92 : 60) + titleH + 30, room = bottom - top - (who ? 62 : 0) - 60;
      const m = fit(said || '', w, room, { font: t.head, lh: 1.22, size: Math.round(46 * scale), min: 22 }), Y = top + 60 + Math.max(0, (room - m.height) * .4);
      text('“', M - 6, Y - 74, 90, 110, { size: 120, min: 60, head: true, bold: true, color: accentText, role: 'ornament' });
      const node = n.length; text(said, M, Y, w, m.height + 2, { size: 46, min: 22, head: true, edit: B(0, b.body ? 'body' : 'title') }); if (n[node]) { n[node].lh = 1.22; n[node].size = m.size; n[node].used = m.height; n[node].overflow = m.overflow; }
      if (who) { rect(M, Y + m.height + 34, 36, 4, mark); text(who, M + 52, Y + m.height + 20, w - 52, 34, { size: 21, min: 16, bold: true, edit: B(0, 'title') }); }
    },
    quiz() {
      const y = heading() + 32, bottom = footer(), rh = (bottom - y) / Math.max(1, blocks.length), ts = same('title', inner - 110, 34, { size: 24, bold: true });
      blocks.forEach((b, i) => { const Y = y + i * rh; rect(M, Y, inner, rh - 14, tintBg); const q = solid(colors[i % 3], t.ink); rect(M, Y, 66, rh - 14, q); text(String(i + 1), M, Y, 66, rh - 14, { size: 30, min: 20, bold: true, head: true, align: 'center', valign: 'middle', color: inkOn(q, t.ink), on: q }); const th = heightOf(b.title, inner - 110, ts, { bold: true }), bh = Math.min(rh - 34 - th, heightOf(b.body, inner - 110, Math.round(20 * scale))), Y2 = Y + (rh - 14 - th - bh - 6) / 2; text(b.title, M + 90, Y2, inner - 110, th + 2, { fixed: ts, bold: true, on: tintBg, edit: B(i, 'title') }); text(b.body, M + 90, Y2 + th + 6, inner - 110, bh + 2, { size: 20, min: 15, on: tintBg, color: ink, edit: B(i, 'body') }); });
    },
    goals() {
      const y = heading() + 28, bottom = footer(), c = blocks.length > 12 && inner > 1000 ? 5 : blocks.length > 6 ? 4 : 3, rows = Math.ceil(blocks.length / c) || 1, gap = 10, w = (inner - gap * (c - 1)) / c, h = (bottom - y - gap * (rows - 1)) / rows, ts = same('title', w - 66, h - 14, { size: 25, bold: true });
      blocks.forEach((b, i) => { const X = M + (i % c) * (w + gap), Y = y + Math.floor(i / c) * (h + gap); rect(X, Y, w, h, tintBg); rect(X, Y, 5, h, colors[Math.floor(i / c) % 3]); text(String(i + 1), X + 14, Y, 32, h, { size: 22, min: 15, bold: true, head: true, valign: 'middle', on: tintBg, color: readable(accentText, tintBg), maxLines: 1 }); text(b.title, X + 52, Y + 5, w - 62, h - 10, { fixed: ts, bold: true, valign: 'middle', on: tintBg, edit: B(i, 'title') }); });
    }
  };
  function points(x, y, w, h) {
    const c = blocks.length; if (!c) return;
    const cols = c === 4 ? 2 : Math.min(3, c), rows = Math.ceil(c / cols), gx = 40, gy = 26, cw = (w - gx * (cols - 1)) / cols, ch = (h - gy * (rows - 1)) / rows, big = rows === 1;
    const ts = same('title', cw, big ? 100 : 62, { size: big ? 38 : 29, min: 17, bold: true, head: true }), th = Math.max(...blocks.map(b => heightOf(b.title, cw, ts, { bold: true, head: true }))), bs = same('body', cw, ch - th - 40, { size: big ? 27 : 22 });
    const bh = Math.max(...blocks.map(b => heightOf(b.body, cw, bs))), used = Math.min(ch, th + bh + 40), lift = big ? Math.max(0, (h - used) * .38) : 0;
    blocks.forEach((b, i) => { const X = x + (i % cols) * (cw + gx), Y = y + lift + Math.floor(i / cols) * (ch + gy); rect(X, Y, cw, i === 0 && big ? 6 : 3, i === 0 && big ? mark : photo ? '#FFFFFF' : mix(bg, ink, .45)); text(b.title, X, Y + 22, cw, th + 2, { fixed: ts, bold: true, head: true, edit: B(i, 'title') }); text(b.body, X, Y + 34 + th, cw, Math.min(bh + 4, ch - th - 34), { fixed: bs, color: soft, edit: B(i, 'body') }); });
  }
  (L[slide.layout] || L.cards)();
  return n;
}
export function parseNumber(v) {
  const m = String(v ?? '').replace(/(\d)[,\s](?=\d{3})/g, '$1').match(/-?\d+(?:\.\d+)?/); if (!m) return NaN;
  const unit = String(v).slice(String(v).search(/\d/)).match(/[\d.,\s]+(k|m|bn|b|million|billion|thousand)\b/i)?.[1]?.toLowerCase();
  return +m[0] * ({ k: 1e3, thousand: 1e3, m: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9 }[unit] || 1);
}
