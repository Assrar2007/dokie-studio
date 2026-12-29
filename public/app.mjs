// Slide editor. The deck object is the only state that is saved; everything on screen is drawn from it.
import { THEMES, TYPOGRAPHY, SIZES, SURFACES, LAYOUT_INFO, LAYOUTS, SCHEMA, makeSlide, uid, reviewDeck, normalizeDeck } from './lib/model.mjs';
import { MOTIFS } from './lib/art.mjs';
import { mountSlide } from './lib/render.mjs';
import { $, h, field, select, toast, busy, download } from './lib/dom.mjs';
import { api, apiBlob, bootstrap, uploadImage, projectFile, importProject } from './lib/api.mjs';
import { mountModelSettings, describeModel } from './model-settings.mjs';

let deck, index = 0, tab = 'content', assets = [], session, model = null, issues = [];
let past = [], future = [], groupKey = '', groupTime = 0, dirty = false, timer, chain = Promise.resolve(), started = 0, clock;
const thumbs = new Map(), slide = () => deck.slides[index], copy = v => structuredClone(v), RECOVERY = id => 'studio.recovery.' + id;
const guard = fn => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message); } };
const deckStyle = () => ({ theme: deck.theme, typography: deck.typography, accent: deck.accent, size: deck.size });

// ---------- saving ----------
function status(text, kind = '') { $('saveStatus').textContent = text; $('saveStatus').className = kind; }
function changed() { dirty = true; status('Saving…'); clearTimeout(timer); timer = setTimeout(() => save().catch(() => {}), 700); }
function save() {
  clearTimeout(timer); const snapshot = copy(deck);
  chain = chain.catch(() => {}).then(() => api('/api/decks', snapshot));
  return chain.then(() => { if (JSON.stringify(snapshot) === JSON.stringify(deck)) { dirty = false; status(session.hosted ? 'Saved to your private storage' : 'Saved on this computer', 'ok'); } localStorage.removeItem(RECOVERY(snapshot.id)); $('alert').hidden = true; }, e => {
    let kept = ''; try { localStorage.setItem(RECOVERY(deck.id), JSON.stringify({ at: Date.now(), deck })); kept = ' A recovery copy is kept in this browser.'; } catch {}
    status('Not saved', 'bad');
    $('alert').replaceChildren(h('span', {}, `Your last changes are not saved. ${e.message}${kept}`), h('button', { class: 'btn small', onclick: () => save().catch(() => {}) }, 'Try again'), h('button', { class: 'btn small', onclick: guard(async () => download((await projectFile(deck)).blob, name() + '.json')) }, 'Download backup')); $('alert').hidden = false;
    throw e;
  });
}
/** Applies a change with undo. Typing in one field is a single undo step. */
function edit(fn, { key = '', panel = true } = {}) {
  const now = Date.now(); if (!key || key !== groupKey || now - groupTime > 1200) { past.push({ deck: copy(deck), index }); if (past.length > 80) past.shift(); }
  groupKey = key; groupTime = now; future = []; fn(); changed(); draw(panel);
}
function travel(from, to) { if (!from.length) return; to.push({ deck: copy(deck), index }); const s = from.pop(); deck = s.deck; index = Math.min(s.index, deck.slides.length - 1); groupKey = ''; changed(); draw(); }
function openDeck(d) {
  deck = d; index = 0; past = []; future = []; thumbs.clear(); $('thumbnails').replaceChildren(); dirty = false;
  history.replaceState(null, '', '/editor.html?id=' + encodeURIComponent(d.id)); localStorage.setItem('deck.lastDeck', d.id); status('Saved', 'ok'); draw();
  let kept = null; try { kept = JSON.parse(localStorage.getItem(RECOVERY(d.id))); } catch {}
  if (kept?.deck) { $('alert').replaceChildren(h('span', {}, `Unsaved changes from ${new Date(kept.at).toLocaleString()} were found.`), h('button', { class: 'btn small', onclick: () => { $('alert').hidden = true; edit(() => { deck = normalizeDeck(kept.deck); index = 0; }); } }, 'Restore them'), h('button', { class: 'btn small', onclick: () => { localStorage.removeItem(RECOVERY(d.id)); $('alert').hidden = true; } }, 'Discard')); $('alert').hidden = false; }
}

// ---------- drawing ----------
function draw(panel = true) {
  document.title = `${deck.title} · Dokie Studio`; if (document.activeElement !== $('deckTitle')) $('deckTitle').value = deck.title; if (document.activeElement !== $('notesInput')) $('notesInput').value = slide().notes;
  $('slideCount').textContent = `${deck.slides.length} slide${deck.slides.length === 1 ? '' : 's'}`; $('position').textContent = `Slide ${index + 1} · ${LAYOUT_INFO[slide().layout].name}`;
  $('undoBtn').disabled = !past.length; $('redoBtn').disabled = !future.length; $('deleteBtn').disabled = deck.slides.length === 1; $('upBtn').disabled = !index; $('downBtn').disabled = index === deck.slides.length - 1;
  drawPreview(); drawThumbs(); drawChecks(); if (panel || tab === 'check') drawInspector();
}
function drawPreview() { const w = $('previewWrap'), size = SIZES[deck.size]; $('preview').style.width = Math.max(200, Math.min(w.clientWidth, w.clientHeight * size.w / size.h)) + 'px'; mountSlide($('preview'), slide(), deck); }
function drawThumbs() {
  const root = $('thumbnails'), style = JSON.stringify(deckStyle()), keep = new Set(deck.slides.map(s => s.id));
  for (const [id, t] of thumbs) if (!keep.has(id)) { t.el.remove(); thumbs.delete(id); }
  deck.slides.forEach((s, i) => {
    let t = thumbs.get(s.id);
    if (!t) { t = { el: h('button', { class: 'thumb', draggable: true, 'data-id': s.id }), num: h('span'), pic: h('div', { class: 'thumb-pic' }) }; t.el.append(t.num, t.pic); thumbs.set(s.id, t);
      t.el.onclick = () => go(deck.slides.findIndex(x => x.id === s.id));
      t.el.ondragstart = e => { e.dataTransfer.setData('text/slide', s.id); e.dataTransfer.effectAllowed = 'move'; };
      t.el.ondragover = e => { e.preventDefault(); const r = t.el.getBoundingClientRect(); t.el.dataset.drop = e.clientY > r.top + r.height / 2 ? 'after' : 'before'; };
      t.el.ondragleave = () => delete t.el.dataset.drop;
      t.el.ondrop = e => { e.preventDefault(); const after = t.el.dataset.drop === 'after', from = deck.slides.findIndex(x => x.id === e.dataTransfer.getData('text/slide')); delete t.el.dataset.drop; let to = deck.slides.findIndex(x => x.id === s.id) + (after ? 1 : 0); if (from < 0) return; if (from < to) to--; if (from !== to) move(from, to); }; }
    if (root.children[i] !== t.el) root.insertBefore(t.el, root.children[i] || null);
    t.num.textContent = i + 1; t.el.classList.toggle('current', i === index); t.el.setAttribute('aria-current', i === index ? 'true' : 'false'); t.el.setAttribute('aria-label', `Slide ${i + 1}: ${s.title}`);
    const key = style + JSON.stringify(s); if (t.key !== key) { t.key = key; mountSlide(t.pic, s, deck); }
  });
}
const lost = new Set();
document.addEventListener('slide-image-missing', e => { if (lost.has(e.detail)) return; lost.add(e.detail); if (deck) { drawChecks(); if (tab === 'check') drawInspector(); } });
function drawChecks() {
  const known = deck.slides.flatMap((s, i) => (s.flags || []).map(message => ({ slide: i, level: 'warning', message, type: 'generated', fix: 'Check this slide against your sources.', flag: message })));
  const absent = deck.slides.flatMap((s, i) => s.background && lost.has(s.background) ? [{ slide: i, level: 'error', type: 'image', message: 'The image could not be loaded.', fix: 'Choose another in Design.' }] : []);
  issues = [...known, ...absent, ...reviewDeck(deck)].sort((a, b) => ['error', 'warning', 'info'].indexOf(a.level) - ['error', 'warning', 'info'].indexOf(b.level));
  const serious = issues.filter(x => x.level !== 'info'), here = issues.filter(x => x.slide === index && x.level !== 'info');
  $('checkCount').textContent = serious.length || ''; $('checkLine').className = 'check-line' + (here.length ? ' has' : '');
  $('checkLine').textContent = here.length ? `${here[0].message} ${here[0].fix || ''}` : serious.length ? `This slide is ready. ${serious.length} to review on other slides.` : 'All slides pass the layout check.';
  const flagged = new Set(serious.map(x => x.slide)); deck.slides.forEach((s, i) => thumbs.get(s.id)?.el.classList.toggle('flag', flagged.has(i)));
}
const go = i => { if (i < 0 || i >= deck.slides.length) return; index = i; groupKey = ''; draw(); thumbs.get(slide().id).el.scrollIntoView({ block: 'nearest' }); };
const move = (from, to) => edit(() => { const [s] = deck.slides.splice(from, 1); deck.slides.splice(to, 0, s); index = to; });

// ---------- inspector ----------
const line = (obj, key, props = {}) => h(props.rows ? 'textarea' : 'input', { value: obj[key] || '', 'data-field': props.path || key, ...props, oninput: e => edit(() => { obj[key] = e.target.value; }, { key: slide().id + (props.path || key), panel: false }) });
function contentPanel() {
  const s = slide(), info = LAYOUT_INFO[s.layout], refs = deck.references;
  const fields = { timeline: ['label', 'Date'], roadmap: ['label', 'Period'], casestudy: ['label', 'Label'], metrics: ['value', 'Figure'], chart: ['value', 'Figure'], quiz: ['answer', 'Answer (shown on request)'] }[s.layout];
  return [field('Title', line(s, 'title', { rows: 2, maxLength: 180 })), field('Supporting line', line(s, 'subtitle', { rows: 2, maxLength: 500 })), field('Small heading', line(s, 'eyebrow', { maxLength: 80 })),
    info.max > 0 && h('h3', {}, 'Items'), ...(info.max > 0 || s.blocks.length ? s.blocks : []).map((b, i) => h('fieldset', { class: 'item' + (i >= info.max ? ' unseen' : '') }, h('legend', {}, `Item ${i + 1}${i >= info.max ? ' (not shown in this layout)' : ''}`),
      h('div', { class: 'item-tools' }, h('button', { class: 'icon', type: 'button', disabled: !i, 'aria-label': `Move item ${i + 1} up`, onclick: () => edit(() => s.blocks.splice(i - 1, 0, ...s.blocks.splice(i, 1))) }, '↑'), h('button', { class: 'icon', type: 'button', disabled: i === s.blocks.length - 1, 'aria-label': `Move item ${i + 1} down`, onclick: () => edit(() => s.blocks.splice(i + 1, 0, ...s.blocks.splice(i, 1))) }, '↓'), h('button', { class: 'icon', type: 'button', 'aria-label': `Remove item ${i + 1}`, onclick: () => edit(() => s.blocks.splice(i, 1)) }, '×')),
      fields && field(fields[1], line(b, fields[0], { path: `blocks.${i}.${fields[0]}`, maxLength: 160 })), field(s.layout === 'quote' ? 'Speaker' : 'Heading', line(b, 'title', { path: `blocks.${i}.title`, maxLength: 140 })), s.layout !== 'goals' && s.layout !== 'chart' && field(s.layout === 'comparison' ? 'Points, one per line' : s.layout === 'quote' ? 'Quotation' : 'Text', line(b, 'body', { path: `blocks.${i}.body`, rows: 3, maxLength: 700 })),
      refs.length ? field('Reference', select([['', 'None'], ...refs.map(r => [r.id, r.title.slice(0, 60)])], b.ref || '', v => edit(() => { if (v) { b.ref = v; const r = refs.find(x => x.id === v); if (!s.sources.some(x => x.startsWith(r.title))) s.sources.push(r.title); } else delete b.ref; }))) : null)),
    info.max > 0 && s.blocks.length < info.max && h('button', { class: 'btn full', type: 'button', onclick: () => edit(() => s.blocks.push({ title: 'New point', body: '' })) }, 'Add item'),
    field('Key message at the bottom', line(s, 'takeaway', { rows: 2, maxLength: 260 })), field('Sources shown on this slide', h('textarea', { rows: 2, value: s.sources.join('\n'), placeholder: 'One per line', oninput: e => edit(() => { s.sources = e.target.value.split('\n').filter(x => x.trim()); }, { key: s.id + 'src', panel: false }) }))];
}
function designPanel() {
  const s = slide(), grid = h('div', { class: 'layout-grid' }), art = !s.background && ['hero', 'closing', 'editorial', 'feature', 'casestudy', 'quote'].includes(s.layout);
  requestAnimationFrame(() => { for (const l of LAYOUTS) { const pic = h('div', { class: 'layout-pic' }), b = h('button', { type: 'button', class: s.layout === l ? 'on' : '', 'aria-pressed': String(s.layout === l), title: LAYOUT_INFO[l].use, onclick: () => edit(() => { s.layout = l; }) }, pic, h('span', {}, LAYOUT_INFO[l].name)); grid.append(b); mountSlide(pic, s.blocks.length || !LAYOUT_INFO[l].min ? { ...s, layout: l } : { ...s, layout: l, blocks: Array.from({ length: LAYOUT_INFO[l].min }, (_, i) => ({ title: `Point ${i + 1}`, body: '', value: String(3 - i) })) }, deck); } });
  const images = h('div', { class: 'asset-grid' }, assets.map(a => h('button', { type: 'button', class: s.background === a.url ? 'on' : '', title: `${a.label}. ${a.credit}`, 'aria-label': a.label, onclick: () => edit(() => { s.background = a.url; s.alt = a.category === 'Uploads' ? '' : a.label; }) }, h('img', { src: a.url, alt: '', loading: 'lazy' }))));
  return [h('h3', {}, 'Layout'), grid, h('h3', {}, 'Background'), h('div', { class: 'segments' }, Object.entries(SURFACES).map(([k, n]) => h('button', { type: 'button', 'aria-pressed': String(s.surface === k), disabled: k === 'photo' && !s.background, title: k === 'photo' && !s.background ? 'Choose an image first' : n, onclick: () => edit(() => { s.surface = k; }) }, n))),
    s.surface === 'photo' && field(`Background darkness ${Math.round(s.overlay * 100)}%`, h('input', { type: 'range', min: .15, max: .92, step: .01, value: s.overlay, oninput: e => { edit(() => { s.overlay = +e.target.value; }, { key: s.id + 'overlay', panel: false }); } })),
    field('Text size', h('input', { type: 'range', min: .75, max: 1.25, step: .05, value: s.fontScale, oninput: e => edit(() => { s.fontScale = +e.target.value; }, { key: s.id + 'scale', panel: false }) })),
    art && field('Artwork', select([['auto', 'Suited to the layout'], ...Object.entries(MOTIFS)], s.art, v => edit(() => { s.art = v; }))),
    h('h3', {}, 'Image'), h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn', onclick: () => $('imageUpload').click() }, s.background ? 'Replace image' : 'Upload image'), s.background && h('button', { type: 'button', class: 'btn', onclick: () => edit(() => { s.background = ''; s.alt = ''; if (s.surface === 'photo') s.surface = 'ink'; }) }, 'Remove image')),
    s.background && field('Image description', line(s, 'alt', { maxLength: 300, placeholder: 'What a person who cannot see it should know' })), s.background && s.surface !== 'photo' && !['hero', 'closing', 'editorial', 'feature', 'casestudy', 'quote'].includes(s.layout) && h('p', { class: 'form-note' }, 'This layout shows the image only when Background is set to “Full-slide image”.'), h('details', {}, h('summary', {}, 'Choose from the library'), images)];
}
function deckPanel() {
  const accent = h('input', { type: 'color', value: (deck.accent || THEMES[deck.theme].accent).toLowerCase(), oninput: e => edit(() => { deck.accent = e.target.value.toUpperCase(); }, { key: 'accent', panel: false }) });
  return [h('h3', {}, 'Theme'), h('div', { class: 'theme-grid' }, Object.entries(THEMES).map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(deck.theme === k), onclick: () => edit(() => { deck.theme = k; deck.accent = ''; }) }, h('span', { class: 'chips', style: `background:linear-gradient(90deg,${t.panel} 40%,${t.accent} 40% 65%,${t.secondary} 65% 80%,${t.paper} 80%)` }), t.name))),
    h('div', { class: 'row' }, field('Accent colour', accent), deck.accent && h('button', { type: 'button', class: 'btn small', onclick: () => edit(() => { deck.accent = ''; }) }, 'Use theme colour')),
    field('Typography', select([['', 'Theme default'], ...Object.entries(TYPOGRAPHY).map(([k, t]) => [k, t.name])], deck.typography, v => edit(() => { deck.typography = v; }))), field('Slide size', select(Object.entries(SIZES).map(([k, s]) => [k, s.name]), deck.size, v => edit(() => { deck.size = v; }))), field('Motion when presenting', select([['rise', 'Gentle rise'], ['fade', 'Fade'], ['none', 'None']], deck.motion, v => edit(() => { deck.motion = v; })), 'PowerPoint files use a fade between slides.'),
    h('h3', {}, 'References'), !deck.references.length && h('p', { class: 'muted' }, 'Add references here, then attach them to items in Content.'), ...deck.references.map((r, i) => h('fieldset', { class: 'item' }, h('legend', {}, r.id), h('div', { class: 'item-tools' }, h('button', { type: 'button', class: 'icon', 'aria-label': `Remove ${r.title}`, onclick: () => edit(() => { deck.references.splice(i, 1); for (const s of deck.slides) for (const b of s.blocks) if (b.ref === r.id) delete b.ref; }) }, '×')), field('Title', line(r, 'title', { path: 'ref' + i, maxLength: 300 })), field('Link', line(r, 'url', { path: 'url' + i, type: 'url', maxLength: 600 })))),
    h('button', { type: 'button', class: 'btn full', onclick: () => edit(() => { let n = 1; while (deck.references.some(r => r.id === 'S' + n)) n++; deck.references.push({ id: 'S' + n, title: 'New reference', url: '', kind: '' }); }) }, 'Add reference')];
}
function checkPanel() {
  if (!issues.length) return [h('p', { class: 'muted' }, 'Nothing to fix. Text fits, contrast is readable, and slides with statistics name a source.')];
  return [h('p', { class: 'muted' }, 'These checks look at fit, contrast, balance and sources. They do not judge whether a statement is true.'), h('ul', { class: 'issues' }, issues.map(x => h('li', { class: x.level }, h('button', { type: 'button', onclick: () => go(x.slide) }, h('strong', {}, `Slide ${x.slide + 1}`), h('span', {}, x.message), x.fix && h('small', {}, x.fix)), x.flag && h('button', { type: 'button', class: 'btn small', onclick: () => edit(() => { const s = deck.slides[x.slide]; s.flags = s.flags.filter(f => f !== x.flag); }) }, 'Checked'))))];
}
function drawInspector() {
  document.querySelectorAll('[data-tab]').forEach(b => { b.setAttribute('aria-selected', String(b.dataset.tab === tab)); b.tabIndex = b.dataset.tab === tab ? 0 : -1; });
  const root = $('inspector'), top = root.scrollTop, open = [...root.querySelectorAll('details')].some(d => d.open), focus = document.activeElement?.dataset?.field; root.replaceChildren(...{ content: contentPanel, design: designPanel, deck: deckPanel, check: checkPanel }[tab]().filter(Boolean)); root.scrollTop = top; if (open) root.querySelectorAll('details').forEach(d => { d.open = true; }); if (focus) root.querySelector(`[data-field="${focus}"]`)?.focus();
}
const showTab = t => { tab = t; $('inspector').scrollTop = 0; drawInspector(); };

// ---------- editing on the slide ----------
$('preview').onclick = e => { const n = e.target.closest('[data-edit]'); if (!n || n.isContentEditable || n.querySelector('[contenteditable]')) return; if (tab !== 'content') showTab('content'); const f = $('inspector').querySelector(`[data-field="${n.dataset.edit}"]`); f?.scrollIntoView({ block: 'center' }); f?.focus(); };
$('preview').ondblclick = e => {
  const n = e.target.closest('[data-edit]'); if (!n) return; const span = n.firstElementChild, path = n.dataset.edit.split('.'), before = span.textContent; span.contentEditable = 'plaintext-only'; n.classList.add('editing'); span.focus(); getSelection().selectAllChildren(span);
  const finish = keep => { span.onblur = null; const v = span.innerText.replace(/\n$/, ''); if (keep && v !== before) edit(() => { const s = slide(), o = path.length === 3 ? s.blocks[+path[1]] : s; o[path.at(-1)] = v || (path[0] === 'title' ? before : ''); }); else drawPreview(); };
  span.onblur = () => finish(true); span.onkeydown = k => { k.stopPropagation(); if (k.key === 'Escape') finish(false); if (k.key === 'Enter' && !k.shiftKey) { k.preventDefault(); finish(true); } };
};

// ---------- commands ----------
const name = () => deck.title.normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 80) || 'presentation';
const full = () => { if (deck.slides.length < 60) return false; toast('A deck can have up to 60 slides.'); return true; };
const duplicate = () => full() || edit(() => { deck.slides.splice(index + 1, 0, { ...copy(slide()), id: uid() }); index++; });
const removeSlide = () => { if (deck.slides.length > 1) { edit(() => { deck.slides.splice(index, 1); index = Math.min(index, deck.slides.length - 1); }); toast('Slide deleted. Press Ctrl+Z to bring it back.'); } };
$('addBtn').onclick = () => full() || (edit(() => { deck.slides.splice(index + 1, 0, makeSlide({ title: 'Your next idea', layout: slide().layout === 'cards' ? 'split' : 'cards', blocks: [{ title: 'First point', body: 'Explain it in one sentence.' }, { title: 'Second point', body: 'Explain it in one sentence.' }, { title: 'Third point', body: 'Explain it in one sentence.' }] })); index++; }), go(index));
$('duplicateBtn').onclick = duplicate; $('deleteBtn').onclick = removeSlide; $('undoBtn').onclick = () => travel(past, future); $('redoBtn').onclick = () => travel(future, past); $('upBtn').onclick = () => move(index, index - 1); $('downBtn').onclick = () => move(index, index + 1);
$('deckTitle').oninput = e => edit(() => { deck.title = e.target.value.trim() || 'Untitled presentation'; }, { key: 'deck-title', panel: false }); $('notesInput').oninput = e => edit(() => { slide().notes = e.target.value; }, { key: slide().id + 'notes', panel: false });
document.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => showTab(b.dataset.tab); b.onkeydown = e => { const list = [...document.querySelectorAll('[data-tab]')], i = list.indexOf(b) + (e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0); if (list[i] && list[i] !== b) { showTab(list[i].dataset.tab); list[i].focus(); } }; });
$('checkLine').onclick = () => showTab('check');
$('imageUpload').onchange = guard(async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const id = slide().id; toast('Uploading image…'); const r = await uploadImage(f); assets = r.assets; edit(() => { const s = deck.slides.find(x => x.id === id); if (s) { s.background = r.url; s.alt = ''; } }); toast('Image added. Describe it for people who cannot see it.'); });
const menu = open => { $('exportMenu').hidden = !open; $('exportBtn').setAttribute('aria-expanded', String(open)); if (open) $('exportMenu').querySelector('button').focus(); };
$('exportBtn').onclick = e => { e.stopPropagation(); menu($('exportMenu').hidden); }; document.addEventListener('click', e => { if (!e.target.closest('#exportMenu')) menu(false); });
$('exportMenu').onkeydown = e => { const list = [...$('exportMenu').children], i = list.indexOf(document.activeElement); if (e.key === 'ArrowDown') list[(i + 1) % list.length].focus(); if (e.key === 'ArrowUp') list[(i + list.length - 1) % list.length].focus(); if (e.key === 'Escape') { menu(false); $('exportBtn').focus(); } };
document.querySelectorAll('[data-export]').forEach(b => { b.onclick = guard(async () => {
  const kind = b.dataset.export; menu(false);
  if (kind === 'pdf' && !session.capabilities.pdf) { const w = window.open('', '_blank'); try { await save(); } catch (e) { w?.close(); throw e; } const url = '/print.html?id=' + encodeURIComponent(deck.id); if (w) w.location = url; else location.href = url; return; }
  await busy($('exportBtn'), 'Exporting…', async () => {
    if (kind === 'json') { const { blob, missing } = await projectFile(deck); download(blob, name() + '.json'); return toast(missing ? `Project saved, but ${missing} image could not be read.` : 'Project file saved, including your images.'); }
    const { blob, missing } = await apiBlob('/api/export/' + kind, deck); download(blob, `${name()}.${kind}`); const bad = issues.filter(x => x.level === 'error').length;
    toast(missing ? `Exported, but ${missing} image is missing.` : bad ? `Exported. ${bad} layout problem${bad === 1 ? '' : 's'} still need attention in Check.` : 'Export ready.');
  });
}); });
$('openBtn').onclick = guard(async () => { if (dirty) await save(); const b = await bootstrap(); $('deckList').replaceChildren(...b.decks.map(d => h('button', { class: 'deck-row' + (d.id === deck.id ? ' on' : ''), type: 'button', onclick: guard(async () => { openDeck(await api('/api/decks/' + encodeURIComponent(d.id))); $('openDialog').close(); }) }, h('strong', {}, d.title), h('span', {}, `${d.count} slides · ${new Date(d.updatedAt).toLocaleDateString()}`)))); $('openDialog').showModal(); });
$('openClose').onclick = () => $('openDialog').close(); $('projectUpload').onchange = guard(async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const d = await importProject(f); $('openDialog').close(); openDeck(d); toast('Project imported as a new presentation.'); });

// ---------- model and rewriting ----------
const settings = mountModelSettings($('modelRoot'), s => setModel(s.active)); const setModel = m => { model = m; $('modelBtn').textContent = m ? m.name : 'Connect a model'; $('modelBtn').title = describeModel(m); };
$('modelBtn').onclick = () => { $('modelDialog').showModal(); settings.refresh(); }; $('modelClose').onclick = () => $('modelDialog').close();
let running = null;
$('refineIdeas').replaceChildren(...['Use fewer words', 'Turn this into a process', 'Make the title state the point', 'Write fuller speaker notes'].map(t => h('button', { type: 'button', class: 'btn small', onclick: () => { $('refinePrompt').value = t; $('refinePrompt').focus(); } }, t)));
$('refineBtn').onclick = () => { if (!model) { $('modelDialog').showModal(); settings.refresh(); return; } $('refineNote').className = 'form-note'; $('refineNote').textContent = model.local ? 'Runs on this computer.' : 'The text of the selected slides is sent to your remote provider.'; $('refineDialog').showModal(); $('refinePrompt').focus(); };
$('refineCancel').onclick = () => { if (running) running.abort(); else $('refineDialog').close(); }; $('refineDialog').oncancel = e => { if (running) { e.preventDefault(); running.abort(); } };
$('refineForm').onsubmit = async e => {
  e.preventDefault(); const all = new FormData(e.target).get('scope') === 'deck' || $('refineForm').querySelector('[name=scope]:checked').value === 'deck', targets = (all ? deck.slides : [slide()]).map(s => s.id), results = new Map(); running = new AbortController(); let problem = '';
  $('refineSubmit').disabled = true; $('refineNote').className = 'form-note';
  try { for (const [k, id] of targets.entries()) { $('refineNote').textContent = targets.length > 1 ? `Rewriting slide ${k + 1} of ${targets.length}…` : 'Rewriting…'; const s = deck.slides.find(x => x.id === id); if (!s) continue; const r = await api('/api/refine', { slide: s, instruction: $('refinePrompt').value, deck: { title: deck.title } }, running.signal); results.set(id, r.slide); } }
  catch (x) { problem = x.name === 'AbortError' ? 'Stopped.' : x.message; }
  running = null; $('refineSubmit').disabled = false;
  // Finished slides are applied together, so one undo restores everything.
  if (results.size) { edit(() => { deck.slides = deck.slides.map(s => results.get(s.id) || s); }); }
  if (problem) { $('refineNote').className = 'form-note error'; $('refineNote').textContent = `${problem} ${results.size ? `${results.size} slide${results.size === 1 ? ' was' : 's were'} updated.` : 'Nothing was changed.'}`; } else { $('refineDialog').close(); $('refinePrompt').value = ''; toast(`${results.size} slide${results.size === 1 ? '' : 's'} rewritten. Press Ctrl+Z to undo.`); }
};

// ---------- presenting ----------
function showSlide() { const s = slide(), notes = !$('presentNotes').hidden; $('presentCanvas').className = 'motion-' + deck.motion; const box = { w: innerWidth - (notes ? 380 : 0), h: innerHeight - 56 }; $('presentCanvas').style.cssText = `width:${box.w}px;height:${box.h}px`; mountSlide($('presentCanvas'), s, deck, box); $('presentCanvas').style.aspectRatio = 'auto'; $('presentCount').textContent = `${index + 1} / ${deck.slides.length}`; $('presentNotes').textContent = s.notes || 'No notes for this slide.'; const a = s.blocks.filter(b => b.answer); $('answersBtn').hidden = !a.length; $('presentAnswers').textContent = a.map((b, i) => `${i + 1}. ${b.answer}`).join('\n'); $('presentAnswers').hidden = true; }
const presenting = () => !$('presentation').hidden, step = n => { const next = Math.max(0, Math.min(deck.slides.length - 1, index + n)); if (next !== index) { index = next; showSlide(); } };
function present() { $('presentation').hidden = false; started = Date.now(); clearInterval(clock); const tick = () => { const s = Math.floor((Date.now() - started) / 1000); $('presentTime').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }; tick(); clock = setInterval(tick, 1000); showSlide(); $('presentNext').focus(); $('presentation').requestFullscreen?.().catch(() => {}); }
function exit() { $('presentation').hidden = true; clearInterval(clock); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); draw(); $('presentBtn').focus(); }
$('presentBtn').onclick = present; $('exitBtn').onclick = exit; $('presentPrev').onclick = () => step(-1); $('presentNext').onclick = () => step(1); $('notesBtn').onclick = () => { $('presentNotes').hidden = !$('presentNotes').hidden; showSlide(); }; $('answersBtn').onclick = () => { $('presentAnswers').hidden = !$('presentAnswers').hidden; }; $('fullBtn').onclick = guard(() => document.fullscreenElement ? document.exitFullscreen() : $('presentation').requestFullscreen()); document.addEventListener('fullscreenchange', () => presenting() && showSlide());

document.addEventListener('keydown', e => {
  if (!deck || document.querySelector('dialog[open]')) return; const mod = e.ctrlKey || e.metaKey, key = e.key.toLowerCase(), typing = e.target.closest?.('input,textarea,select,[contenteditable]');
  if (presenting()) { if (e.target.closest('button') && [' ', 'enter'].includes(key)) return; if (['arrowright', 'arrowdown', 'pagedown', ' '].includes(key)) { e.preventDefault(); step(1); } if (['arrowleft', 'arrowup', 'pageup', 'backspace'].includes(key)) { e.preventDefault(); step(-1); } if (key === 'home') step(-99); if (key === 'end') step(99); if (key === 'n') $('notesBtn').click(); if (key === 'escape') exit(); return; }
  if (mod && key === 's') { e.preventDefault(); save().then(() => toast('Saved.'), () => {}); return; } if (e.key === 'F5') { e.preventDefault(); present(); return; }
  if (mod && (key === 'z' || key === 'y')) { e.preventDefault(); if (key === 'y' || e.shiftKey) travel(future, past); else travel(past, future); return; }
  if (typing) return; if (mod && key === 'd') { e.preventDefault(); duplicate(); } if (e.altKey && key === 'arrowup' && index) { e.preventDefault(); move(index, index - 1); } else if (e.altKey && key === 'arrowdown' && index < deck.slides.length - 1) { e.preventDefault(); move(index, index + 1); } else if (!e.altKey && !mod && !e.target.closest('[role=tablist],[role=menu]')) { if (['arrowdown', 'pagedown'].includes(key)) { e.preventDefault(); go(index + 1); } if (['arrowup', 'pageup'].includes(key)) { e.preventDefault(); go(index - 1); } if (key === 'delete') removeSlide(); }
});
new ResizeObserver(() => deck && drawPreview()).observe($('previewWrap')); let resizing; addEventListener('resize', () => { clearTimeout(resizing); resizing = setTimeout(() => { if (!deck) return; if (presenting()) showSlide(); for (const t of thumbs.values()) t.key = ''; drawThumbs(); }, 120); });
addEventListener('beforeunload', e => { if (dirty) { save().catch(() => {}); e.preventDefault(); e.returnValue = ''; } });

try {
  session = await bootstrap(); assets = session.assets; setModel(session.model); $('pdfHint').textContent = session.capabilities.pdf ? 'Fixed pages for sharing or printing' : 'Opens a print view to save as PDF';
  const wanted = new URLSearchParams(location.search).get('id') || localStorage.getItem('deck.lastDeck'), found = session.decks.find(d => d.id === wanted) || (new URLSearchParams(location.search).get('id') ? null : session.decks.find(d => d.id === 'sustainability-example') || session.decks[0]);
  if (!found) throw new Error('That presentation was not found. It may have been deleted.');
  openDeck(await api('/api/decks/' + encodeURIComponent(found.id)));
} catch (e) { status('Could not open', 'bad'); $('alert').replaceChildren(h('span', {}, e.message), h('a', { class: 'btn small', href: '/?view=library' }, 'Go to library')); $('alert').hidden = false; }
