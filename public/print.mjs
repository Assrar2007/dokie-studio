import { renderSlide } from './lib/render.mjs';
import { SIZES } from './lib/model.mjs';
const status = document.getElementById('status');
try {
  const r = await fetch('/api/decks/' + encodeURIComponent(new URLSearchParams(location.search).get('id'))); if (!r.ok) throw new Error('This presentation could not be loaded.');
  const deck = await r.json(), { w, h } = SIZES[deck.size]; document.title = deck.title;
  const css = document.createElement('style'); css.textContent = `.page{width:${w}px;height:${h}px}@page{size:${w / 96}in ${h / 96}in;margin:0}`; document.head.append(css);
  for (const s of deck.slides) { const p = document.createElement('section'); p.className = 'page'; p.append(renderSlide(s, deck)); document.getElementById('pages').append(p); }
  await Promise.all([...document.images].map(i => i.decode().catch(() => {}))); await document.fonts.ready;
  status.textContent = `${deck.slides.length} slides. In the print window choose “Save as PDF” and turn on background graphics.`;
  document.getElementById('print').onclick = () => print(); document.documentElement.dataset.ready = 'true';
} catch (e) { status.textContent = e.message; document.documentElement.dataset.ready = 'error'; }
