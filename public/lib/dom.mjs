/** Builds an element. Text children are always inserted as text, never as markup. */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k in el && !['list', 'form'].includes(k) && !k.includes('-')) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat().filter(c => c != null && c !== false));
  return el;
}
export const $ = id => document.getElementById(id);
export function field(label, control, hint) { return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), control, hint && h('span', { class: 'field-hint' }, hint)); }
export const select = (options, value, onchange) => { const s = h('select', { onchange: e => onchange?.(e.target.value) }, options.map(([v, n]) => h('option', { value: v }, n))); s.value = value; return s; };
let timer;
export function toast(message) { const el = $('toast'); el.textContent = message; el.hidden = false; clearTimeout(timer); timer = setTimeout(() => { el.hidden = true; }, Math.max(4000, message.length * 70)); }
export function download(blob, name) { const a = h('a', { href: URL.createObjectURL(blob), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); }
export async function busy(button, label, fn) { const old = [...button.childNodes]; button.disabled = true; button.replaceChildren(label); try { return await fn(); } finally { button.disabled = false; button.replaceChildren(...old); } }
export const fileSize = b => b < 1024 ? `${b} B` : b < 1048576 ? `${Math.round(b / 1024)} KB` : b < 1073741824 ? `${+(b / 1048576).toFixed(1)} MB` : `${(b / 1073741824).toFixed(1)} GB`;
