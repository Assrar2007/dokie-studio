// Original vector artwork, generated from a seed and always contained inside its panel.
import { mix } from './themes.mjs';
export const MOTIFS = { tiles: 'Quarter-circle tiles', orbits: 'Orbits', strata: 'Layered strata', columns: 'Vertical stripes', facets: 'Facets' };
const K = .5523;
function random(seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ h >>> 15, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}
const quarter = (s, corner) => {
  const k = s * (1 - K);
  return [
    [['M', 0, 0], ['L', s, 0], ['C', s, s - k, s - k, s, 0, s], ['Z']],
    [['M', s, 0], ['L', s, s], ['C', k, s, 0, s - k, 0, 0], ['Z']],
    [['M', s, s], ['L', 0, s], ['C', 0, k, k, 0, s, 0], ['Z']],
    [['M', 0, s], ['L', 0, 0], ['C', s - k, 0, s, k, s, s], ['Z']]
  ][corner];
};
export function artwork(motif, seed, x, y, w, h, t) {
  const r = random(seed + motif), n = [], base = t.panel;
  const tint = p => mix(base, '#FFFFFF', p), palette = [t.accent, t.secondary, t.tertiary, tint(.16), tint(.3)];
  const rect = (X, Y, W, H, fill, opacity = 1) => n.push({ kind: 'rect', x: X, y: Y, w: W, h: H, fill, opacity, art: true });
  const ellipse = (X, Y, W, fill, opacity = 1, stroke) => n.push({ kind: 'ellipse', x: X, y: Y, w: W, h: W, fill, opacity, stroke, art: true });
  const path = (X, Y, W, H, d, fill, opacity = 1) => n.push({ kind: 'path', x: X, y: Y, w: W, h: H, d, fill, opacity, art: true });
  rect(x, y, w, h, base);
  if (motif === 'tiles') {
    const across = Math.max(1, Math.round(w / Math.max(90, Math.min(w, h) / 3.2))), s = w / across, rows = Math.max(1, Math.round(h / s)), sh = h / rows;
    let last = -1;
    for (let j = 0; j < rows; j++) for (let i = 0; i < across; i++) {
      const X = x + i * s, Y = y + j * sh, q = Math.min(s, sh); let c = Math.floor(r() * 5); if (c === last) c = (c + 1) % 5; last = c;
      const kind = r();
      if (kind < .18) continue;
      if (kind < .3) rect(X, Y, s, sh, palette[c]);
      else if (kind < .44) ellipse(X + (s - q * .62) / 2, Y + (sh - q * .62) / 2, q * .62, palette[c]);
      else {
        const corner = Math.floor(r() * 4), scale = quarter(1, corner).map(([op, ...v]) => [op, ...v.map((a, k) => a * (k % 2 ? sh : s))]);
        if (kind > .8) rect(X, Y, s, sh, palette[(c + 2) % 5]);
        path(X, Y, s, sh, scale, palette[c]);
      }
    }
  } else if (motif === 'orbits') {
    const R = Math.min(w, h) * .46, cx = x + w / 2, cy = y + h / 2;
    for (let i = 4; i > 0; i--) ellipse(cx - R * i / 4, cy - R * i / 4, R * i / 2, i === 1 ? t.accent : tint(.05 * (5 - i)), 1, i === 1 ? undefined : tint(.34));
    for (let i = 2; i <= 4; i++) { const a = r() * 6.28, d = 14 + r() * R * .1, q = R * i / 4; ellipse(cx + Math.cos(a) * q * .97 - d / 2, cy + Math.sin(a) * q * .97 - d / 2, d, palette[(i + 1) % 3]); }
  } else if (motif === 'strata') {
    const bands = 5, colors = [tint(.1), t.secondary, tint(.22), t.tertiary, t.accent];
    for (let i = 0; i < bands; i++) {
      const top = h * (.2 + i * .155), amp = h * .07, a = (r() - .5) * 2 * amp, b = (r() - .5) * 2 * amp, H = h - top + amp;
      path(x, y + top - amp, w, H, [['M', 0, amp + a], ['C', w * .3, amp - a, w * .55, amp + b, w, amp - b], ['L', w, H], ['L', 0, H], ['Z']], colors[i]);
    }
  } else if (motif === 'columns') {
    // Full-height stripes of uneven width. Artwork must never look like a bar chart with invented values.
    const c = Math.max(5, Math.round(w / 78)), parts = Array.from({ length: c }, () => .35 + r() * r() * 2.2), sum = parts.reduce((a, b) => a + b, 0), hot = Math.floor(c * (.35 + r() * .4));
    let X = x;
    parts.forEach((p, i) => { const W = p / sum * w; if (i === hot || i % 2) rect(X, y, W, h, i === hot ? t.accent : [t.secondary, tint(.1), tint(.2), t.tertiary][(i >> 1) % 4]); X += W; });
  } else {
    const c = Math.max(2, Math.round(w / 170)), rows = Math.max(2, Math.round(h / 170)), cw = w / c, ch = h / rows;
    for (let j = 0; j < rows; j++) for (let i = 0; i < c; i++) {
      const flip = r() > .5, a = palette[Math.floor(r() * 5)], b = tint(.04 + r() * .2);
      path(x + i * cw, y + j * ch, cw, ch, flip ? [['M', 0, 0], ['L', cw, 0], ['L', 0, ch], ['Z']] : [['M', 0, 0], ['L', cw, 0], ['L', cw, ch], ['Z']], r() > .45 ? a : b);
      path(x + i * cw, y + j * ch, cw, ch, flip ? [['M', cw, 0], ['L', cw, ch], ['L', 0, ch], ['Z']] : [['M', 0, 0], ['L', cw, ch], ['L', 0, ch], ['Z']], b);
    }
  }
  return n;
}
