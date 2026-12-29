// The only scene-to-HTML serializer. Editor, presenter, print view and portable HTML all use it.
import { FALLBACK } from './themes.mjs';
export const escapeHtml = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const f = v => +(+v).toFixed(2);
export const pathData = d => d.map(([op, ...v]) => op + v.map(f).join(' ')).join('');
export function nodeHtml(n, i = 0, image = src => src) {
  const box = `left:${f(n.x)}px;top:${f(n.y)}px;width:${f(n.w)}px;height:${f(n.h)}px;`, op = n.opacity != null && n.opacity !== 1 ? `opacity:${n.opacity};` : '';
  if (n.kind === 'image') return `<img class="slide-node slide-image" src="${escapeHtml(image(n.src))}" alt="${escapeHtml(n.alt || '')}" style="${box}">`;
  if (n.kind === 'rect') return `<div class="slide-node" style="${box}${op}background:${n.fill};${n.radius ? `border-radius:${n.radius}px;` : ''}${n.shadow ? 'box-shadow:0 10px 28px rgba(15,23,42,.14);' : ''}"></div>`;
  if (n.kind === 'ellipse') return `<div class="slide-node" style="${box}${op}background:${n.fill};border-radius:50%;${n.stroke ? `border:1.5px solid ${n.stroke};` : ''}"></div>`;
  if (n.kind === 'path') return `<svg class="slide-node" aria-hidden="true" style="${box}${op}" viewBox="0 0 ${f(n.w)} ${f(n.h)}" preserveAspectRatio="none"><path d="${pathData(n.d)}" fill="${n.fill}"/></svg>`;
  if (n.kind === 'line') {
    const x = Math.min(n.x, n.x2), y = Math.min(n.y, n.y2), w = Math.abs(n.x2 - n.x), h = Math.abs(n.y2 - n.y);
    return `<svg class="slide-node" aria-hidden="true" style="left:${f(x)}px;top:${f(y)}px;width:${f(Math.max(1, w))}px;height:${f(Math.max(1, h))}px;overflow:visible"><line x1="${f(n.x - x)}" y1="${f(n.y - y)}" x2="${f(n.x2 - x)}" y2="${f(n.y2 - y)}" stroke="${n.color}" stroke-width="${n.width || 2}"/></svg>`;
  }
  const justify = { middle: 'center', bottom: 'flex-end' }[n.valign] || 'flex-start';
  return `<div class="slide-node slide-text" ${n.edit ? `data-edit="${n.edit}"` : ''} style="${box}font:${n.bold ? 700 : 400} ${f(n.size)}px/${n.lh} ${escapeHtml(FALLBACK[n.font] || n.font)};color:${n.color};text-align:${n.align || 'left'};justify-content:${justify};${n.track ? `letter-spacing:${n.track}px;` : ''}--delay:${Math.min(i * .025, .6).toFixed(3)}s"><span>${escapeHtml(n.text)}</span></div>`;
}
export const sceneHtml = (nodes, image) => nodes.map((n, i) => nodeHtml(n, i, image)).join('');
export const SLIDE_CSS = '.slide-canvas{position:relative;overflow:hidden;transform-origin:0 0}.slide-node{position:absolute;box-sizing:border-box;display:block}.slide-image{object-fit:cover}.slide-text{display:flex;flex-direction:column;white-space:pre-wrap;overflow-wrap:break-word}.slide-text>span{display:block;width:100%}';
