// Builds an HTML contact sheet of every starter slide plus stress cases, for visual review.
// Usage: node scripts/contact-sheet.mjs <output.html> [starter id | sample | stress] [size]
import fs from 'node:fs';
import { normalizeDeck, scene, SIZES, reviewDeck, THEMES } from '../public/lib/model.mjs';
import { STARTERS, starterDeck } from '../public/lib/starters.mjs';
import { exampleDeck } from '../public/lib/seed.mjs';
import { stressDeck } from '../tests/fixtures.mjs';
import { sceneHtml, SLIDE_CSS } from '../public/lib/draw.mjs';
const [out, which = 'all', size = '16:9'] = process.argv.slice(2);
const catalog = JSON.parse(fs.readFileSync(new URL('../public/assets/catalog.json', import.meta.url)));
const decks = [...STARTERS.map(s => [s.id, () => starterDeck(s.id, { size })]), ['sample', () => normalizeDeck({ ...exampleDeck(catalog), size })], ['stress', () => stressDeck(size)], ...Object.keys(THEMES).map(t => ['theme-' + t, () => starterDeck('proposal', { theme: t, typography: '', size })])];
const { w, h } = SIZES[size], root = new URL('../public/', import.meta.url), k = .5;
let html = `<style>${SLIDE_CSS}body{margin:0;background:#888;display:flex;flex-wrap:wrap;gap:8px;padding:8px}.f{width:${w * k}px;height:${h * k}px;overflow:hidden}.slide-canvas{transform:scale(${k})}</style>`;
for (const [id, make] of decks) if (which === 'all' || which.split(',').includes(id)) {
  const d = make(); for (const x of reviewDeck(d)) console.log(id, x.slide + 1, d.slides[x.slide].layout, x.level, x.message);
  html += d.slides.map(s => `<div class="f"><div class="slide-canvas" style="width:${w}px;height:${h}px">${sceneHtml(scene(s, d), src => new URL('.' + src, root).href)}</div></div>`).join('');
}
fs.writeFileSync(out, html);
