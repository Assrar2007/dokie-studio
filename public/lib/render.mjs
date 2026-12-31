import { scene, SIZES } from './model.mjs';
import { sceneHtml, SLIDE_CSS } from './draw.mjs';
if (!document.getElementById('slide-css')) { const s = document.createElement('style'); s.id = 'slide-css'; s.textContent = SLIDE_CSS; document.head.append(s); }
export function renderSlide(slide, deck) {
  const el = document.createElement('div'), size = SIZES[deck.size] || SIZES['16:9'];
  el.className = 'slide-canvas'; el.style.width = size.w + 'px'; el.style.height = size.h + 'px';
  el.innerHTML = sceneHtml(scene(slide, deck));
  el.querySelectorAll('img').forEach(img => img.addEventListener('error', () => {
    const box = document.createElement('div'), full = parseFloat(img.style.width) >= size.w && parseFloat(img.style.height) >= size.h, text = 'Image missing. Choose another in Design.';
    box.className = 'slide-node missing-image'; box.style.cssText = img.style.cssText + 'background:#C9CED6;color:#1f2937;display:grid;place-items:center;font:600 20px Arial;text-align:center';
    if (!full) box.textContent = text;
    img.replaceWith(box);
    // Behind a whole slide the notice would sit under the text, so it goes in the bottom margin instead.
    if (full) { const chip = document.createElement('div'); chip.className = 'slide-node missing-image'; chip.style.cssText = `left:72px;top:${size.h - 44}px;width:${size.w - 144}px;height:30px;color:#fff;font:600 18px/30px Arial;text-align:center`; chip.textContent = text; el.append(chip); }
    document.dispatchEvent(new CustomEvent('slide-image-missing', { detail: img.getAttribute('src') }));
  }, { once: true }));
  return el;
}
/** Draws a slide scaled to its container's width, or fitted to a given box. */
export function mountSlide(container, slide, deck, box) {
  const el = renderSlide(slide, deck), size = SIZES[deck.size] || SIZES['16:9'];
  container.replaceChildren(el);
  const s = box ? Math.min(box.w / size.w, box.h / size.h) : container.clientWidth / size.w;
  el.style.transform = `scale(${s})`; container.style.aspectRatio = `${size.w} / ${size.h}`;
  if (box) { el.style.position = 'absolute'; el.style.left = (box.w - size.w * s) / 2 + 'px'; el.style.top = (box.h - size.h * s) / 2 + 'px'; }
  return s;
}
