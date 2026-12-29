// One self-contained file: images inside, keyboard navigation, notes, answers and print.
import path from 'node:path';
import { scene, SIZES } from './public/lib/model.mjs';
import { sceneHtml, SLIDE_CSS, escapeHtml } from './public/lib/draw.mjs';
export async function buildHtml(deck, readImage, missing = []) {
  const { w, h } = SIZES[deck.size] || SIZES['16:9'], scenes = deck.slides.map(s => scene(s, deck)), cache = new Map();
  for (const src of new Set(scenes.flat().filter(n => n.kind === 'image').map(n => n.src))) {
    try { cache.set(src, `data:image/${path.extname(src).slice(1).toLowerCase().replace('jpg', 'jpeg')};base64,${(await readImage(src)).toString('base64')}`); }
    catch { missing.push(src); cache.set(src, 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><rect width="16" height="9" fill="#C9CED6"/></svg>')); }
  }
  // Each picture is stored once as a CSS-free template attribute, then assigned on load, so repeats add no weight.
  const keys = [...cache.keys()], pages = deck.slides.map((s, i) => `<section class="page${i ? '' : ' active'}" aria-label="Slide ${i + 1}: ${escapeHtml(s.title)}"><div class="slide-canvas">${sceneHtml(scenes[i], src => '#img' + keys.indexOf(src)).replace(/src="#img(\d+)"/g, 'data-img="$1"')}</div><aside class="notes">${escapeHtml(s.notes)}</aside><aside class="answers">${escapeHtml(s.blocks.filter(b => b.answer).map((b, j) => `${j + 1}. ${b.answer}`).join('\n'))}</aside></section>`).join('\n');
  const script = `const images=${JSON.stringify([...cache.values()])};document.querySelectorAll('[data-img]').forEach(e=>e.src=images[e.dataset.img]);
const pages=[...document.querySelectorAll('.page')],$=i=>document.getElementById(i);let index=0;
function scale(){document.documentElement.style.setProperty('--s',Math.min(innerWidth/${w},(innerHeight-64)/${h}))}
function show(n){index=Math.max(0,Math.min(pages.length-1,n));pages.forEach((p,i)=>p.classList.toggle('active',i===index));$('count').textContent=(index+1)+' / '+pages.length;document.body.classList.remove('show-answers');$('answers').hidden=!pages[index].querySelector('.answers').textContent.trim()}
$('prev').onclick=()=>show(index-1);$('next').onclick=()=>show(index+1);$('notes').onclick=()=>document.body.classList.toggle('show-notes');$('answers').onclick=()=>document.body.classList.toggle('show-answers');$('print').onclick=()=>print();
addEventListener('keydown',e=>{if(e.target.closest('button')&&e.key===' ')return;if(['ArrowRight','PageDown',' '].includes(e.key)){e.preventDefault();show(index+1)}if(['ArrowLeft','PageUp'].includes(e.key)){e.preventDefault();show(index-1)}if(e.key==='Home')show(0);if(e.key==='End')show(pages.length-1)});
addEventListener('resize',scale);scale();show(0);`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(deck.title)}</title><style>${SLIDE_CSS}
*{box-sizing:border-box}body{margin:0;background:#0d1117;color:#fff;font:15px 'Segoe UI',Arial,sans-serif;overflow:hidden}.page{display:none}.page.active{display:block}.slide-canvas{width:${w}px;height:${h}px;position:absolute;left:calc((100vw - ${w}px*var(--s))/2);top:calc((100vh - 64px - ${h}px*var(--s))/2);transform:scale(var(--s,1))}
.notes,.answers{display:none;position:fixed;bottom:72px;max-width:440px;max-height:40vh;overflow:auto;padding:18px;background:#1b2330;border-radius:8px;white-space:pre-wrap;line-height:1.55}.notes{right:20px}.answers{left:20px}.show-notes .active .notes,.show-answers .active .answers{display:block}
nav{position:fixed;bottom:0;left:0;right:0;height:56px;display:flex;justify-content:center;align-items:center;gap:6px}button{min-height:40px;background:#1b2330;border:1px solid #334155;border-radius:7px;color:#fff;padding:0 14px;font:inherit;cursor:pointer}button:focus-visible{outline:3px solid #8ab4ff}#count{min-width:70px;text-align:center}
${deck.motion === 'none' ? '' : `.active .slide-text{animation:enter .45s both;animation-delay:var(--delay)}@keyframes enter{from{opacity:0;transform:translateY(${deck.motion === 'rise' ? 14 : 0}px)}}@media(prefers-reduced-motion:reduce){.slide-text{animation:none!important}}`}
@page{size:${w / 96}in ${h / 96}in;margin:0}@media print{body{background:#fff;overflow:visible;print-color-adjust:exact;-webkit-print-color-adjust:exact}.page,.page.active{display:block;position:relative;width:${w}px;height:${h}px;overflow:hidden;break-after:page}.page:last-of-type{break-after:auto}.slide-canvas{position:static;transform:none}.slide-text{animation:none!important}nav,.notes,.answers{display:none!important}}
</style></head><body>${pages}<nav><button id="prev" aria-label="Previous slide">←</button><span id="count" role="status"></span><button id="next" aria-label="Next slide">→</button><button id="answers" hidden>Reveal answers</button><button id="notes">Notes</button><button id="print">Print or save PDF</button></nav><script>${script}</script></body></html>`;
}
