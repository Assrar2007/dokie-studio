import { METRICS } from './metrics.mjs';
const SAFETY = 1.015; // Renderers round glyph positions differently; keep a small reserve.

export function textWidth(text, { font = 'Arial', size = 20, bold = false, track = 0 } = {}) {
  const m = (METRICS[font] || METRICS.Arial)[bold ? 1 : 0];
  let units = 0, n = 0;
  for (const ch of String(text)) {
    const code = ch.codePointAt(0);
    units += code >= 32 && code < 127 ? m.ascii[code - 32] : m.extra[ch] ?? (code > 0x2e80 ? 1000 : 600);
    n++;
  }
  return (units / 1000 * size + n * track) * SAFETY;
}
export function wrap(text, w, style) {
  const lines = [];
  for (const paragraph of String(text ?? '').split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/)) {
      const next = line ? line + ' ' + word : word;
      if (line && textWidth(next, style) > w) { lines.push(line); line = word; } else line = next;
    }
    lines.push(line);
  }
  return lines;
}
/** Largest size between min and size that fits the box. A single word wider than the box also counts as not fitting. */
export function fit(text, w, h, { size = 20, min = 16, lh = 1.3, maxLines = 99, ...style } = {}) {
  let s = size, lines;
  for (;;) {
    lines = wrap(text, w, { ...style, size: s });
    const ok = lines.length * s * lh <= h + .5 && lines.length <= maxLines && lines.every(l => textWidth(l, { ...style, size: s }) <= w + .5);
    if (ok || s <= min) return { size: s, lines: lines.length, height: Math.ceil(lines.length * s * lh), widest: Math.max(...lines.map(l => textWidth(l, { ...style, size: s }))), overflow: !ok };
    s = Math.max(min, s - 1);
  }
}
/** One shared size for sibling texts, so a row never mixes type sizes. */
export const fitAll = (texts, w, h, style) => Math.min(...texts.map(t => fit(t, w, h, style).size), style.size);
