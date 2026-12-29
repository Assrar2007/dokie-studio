// Guided creation: brief, then an outline the user can change, then slides.
import { h, field, select, toast, busy } from './lib/dom.mjs';
import { api, apiStream, fileData, uploadImage } from './lib/api.mjs';
import { LAYOUT_INFO, THEMES, SIZES } from './lib/model.mjs';
import { describeModel } from './model-settings.mjs';

const PURPOSES = ['Explain a topic', 'Persuade people to act', 'Report progress or results', 'Teach a skill', 'Pitch an idea'], TONES = ['Clear and professional', 'Academic and precise', 'Warm and conversational', 'Bold and persuasive'];
const OPEN_SOURCES = { wikipedia: 'Wikipedia', openalex: 'OpenAlex', crossref: 'Crossref', arxiv: 'arXiv', europepmc: 'Europe PMC' };

export function openCreate({ topic = '', sources = [], count = 8, theme = 'auto', preferences = {}, model, enabledSources = [], images = [], onSettings }) {
  const brief = { topic, audience: preferences.audience || '', purpose: PURPOSES[0], tone: preferences.tone || TONES[0], direction: '', count }, look = { theme, size: '16:9' };
  let outline = null, stop = null;
  const dialog = h('dialog', { class: 'create-dialog', 'aria-labelledby': 'create-title', oncancel: e => { if (stop) { e.preventDefault(); stop.abort(); } }, onclose: () => { stop?.abort(); dialog.remove(); } });
  const steps = n => h('ol', { class: 'steps' }, ['Brief', 'Outline', 'Slides'].map((s, i) => h('li', { class: i === n ? 'current' : i < n ? 'done' : '', 'aria-current': i === n ? 'step' : null }, s)));
  const frame = (n, title, bodyNodes, actions) => { dialog.replaceChildren(h('header', { class: 'create-head' }, steps(n), h('button', { type: 'button', class: 'close', 'aria-label': 'Close', onclick: () => dialog.close() }, '×')), h('h2', { id: 'create-title' }, title), h('div', { class: 'create-body' }, bodyNodes), h('footer', { class: 'create-foot' }, actions)); };
  const error = h('p', { class: 'form-note error', role: 'alert' });
  const input = (key, props = {}) => h(props.rows ? 'textarea' : 'input', { value: brief[key], maxLength: 1000, ...props, oninput: e => { brief[key] = e.target.value; } });

  function showBrief() {
    error.textContent = '';
    const list = h('ul', { class: 'source-list' }), pictures = h('div', { class: 'picture-list' });
    const drawSources = () => { list.replaceChildren(...sources.map((s, i) => h('li', {}, h('div', {}, h('strong', {}, s.title), h('span', {}, `${s.text.trim().split(/\s+/).length.toLocaleString()} words${s.notice ? ` · ${s.notice}` : ''}`)), h('button', { type: 'button', class: 'btn small', 'aria-label': `Remove ${s.title}`, onclick: () => { sources.splice(i, 1); drawSources(); } }, 'Remove')))); };
    const drawPictures = () => pictures.replaceChildren(...images.map((p, i) => h('figure', {}, h('img', { src: p.url, alt: p.alt }), h('input', { value: p.alt, placeholder: 'Describe this image', 'aria-label': 'Image description', oninput: e => { p.alt = e.target.value; } }), h('button', { type: 'button', class: 'btn small', onclick: () => { images.splice(i, 1); drawPictures(); } }, 'Remove'))));
    const status = h('p', { class: 'form-note', role: 'status' });
    const addFiles = async files => { for (const f of files) { status.className = 'form-note'; status.textContent = `Reading ${f.name}…`; try { if (f.type.startsWith('image/')) { const r = await uploadImage(f); images.push({ url: r.url, alt: '' }); drawPictures(); } else { const r = await api('/api/import', await fileData(f)); sources.push({ title: f.name, text: r.text, kind: 'Upload' }); drawSources(); } status.textContent = ''; } catch (e) { status.className = 'form-note error'; status.textContent = e.message; } } };
    const picker = h('input', { type: 'file', multiple: true, hidden: true, accept: '.txt,.md,.csv,.pdf,.pptx,.docx,.png,.jpg,.jpeg,.webp', onchange: e => { addFiles([...e.target.files]); e.target.value = ''; } });
    const link = h('input', { type: 'url', placeholder: 'https://', 'aria-label': 'Web page address' }), query = h('input', { placeholder: 'Search words', 'aria-label': 'Search open research', value: brief.topic.slice(0, 120) }), results = h('div', { class: 'research-results' });
    const kinds = Object.entries(OPEN_SOURCES).map(([k, n]) => [k, n, h('input', { type: 'checkbox', checked: enabledSources.length ? enabledSources.includes(k) : k === 'wikipedia' })]);
    const addLink = async e => { try { const r = await busy(e.currentTarget, 'Reading…', () => api('/api/sources/fetch-url', { url: link.value })); sources.push({ title: r.title, url: r.url, text: r.text, kind: 'Web page', notice: r.notice }); link.value = ''; drawSources(); status.textContent = ''; } catch (x) { status.className = 'form-note error'; status.textContent = x.message; } };
    const search = async e => { try { const types = kinds.filter(k => k[2].checked).map(k => k[0]); if (!types.length) throw new Error('Select at least one source.'); const r = await busy(e.currentTarget, 'Searching…', () => api('/api/sources/search', { query: query.value, types }));
      results.replaceChildren(...r.unavailable.map(u => h('p', { class: 'form-note error' }, `${OPEN_SOURCES[u.source]} did not respond: ${u.message}`)), ...(r.results.length ? r.results.map(x => h('div', { class: 'result' }, h('div', {}, h('strong', {}, x.title), h('span', {}, `${x.source} · ${x.text}`), h('a', { href: x.url, target: '_blank', rel: 'noopener noreferrer' }, 'Open')), h('button', { type: 'button', class: 'btn small', onclick: ev => { sources.push({ title: x.title, url: x.url, text: x.text, kind: x.source }); ev.currentTarget.disabled = true; ev.currentTarget.textContent = 'Added'; drawSources(); } }, 'Add'))) : [h('p', { class: 'muted' }, 'Nothing matched. Try fewer or simpler words.')])); } catch (x) { results.replaceChildren(h('p', { class: 'form-note error' }, x.message)); } };
    drawSources(); drawPictures();
    frame(0, 'What should this presentation do?', [
      field('Topic', input('topic', { rows: 3, required: true, placeholder: 'What is it about, and what should people remember?' })),
      h('div', { class: 'form-grid' }, field('Audience', input('audience', { placeholder: 'Who will be in the room?' })), field('Purpose', select(PURPOSES.map(x => [x, x]), brief.purpose, v => { brief.purpose = v; })), field('Tone', select(TONES.map(x => [x, x]), brief.tone, v => { brief.tone = v; })), field('Number of slides', h('input', { type: 'number', min: 3, max: 20, value: brief.count, oninput: e => { brief.count = +e.target.value; } }))),
      h('fieldset', { class: 'theme-pick' }, h('legend', {}, 'Visual direction'), h('div', { class: 'swatches' }, [['auto', { name: 'Choose for me' }], ...Object.entries(THEMES)].map(([k, t]) => h('label', { class: 'swatch' }, h('input', { type: 'radio', name: 'create-theme', value: k, checked: look.theme === k, onchange: () => { look.theme = k; } }), h('span', { class: 'chips', style: k === 'auto' ? 'background:linear-gradient(90deg,#2B50E2 33%,#ECA24C 33% 66%,#0B7A8C 66%)' : `background:linear-gradient(90deg,${t.panel} 40%,${t.accent} 40% 65%,${t.secondary} 65% 80%,${t.paper} 80%)` }), t.name))),
        h('div', { class: 'form-grid' }, field('Notes on style', input('direction', { placeholder: 'For example: calm, plenty of space, few words' })), field('Slide size', select(Object.entries(SIZES).map(([k, s]) => [k, s.name]), look.size, v => { look.size = v; })))),
      h('fieldset', {}, h('legend', {}, 'Sources and images'), h('p', { class: 'muted' }, 'Figures and quotations are only used when a source supports them.'), list, pictures, status, h('div', { class: 'row' }, picker, h('button', { type: 'button', class: 'btn', onclick: () => picker.click() }, 'Add files or images')),
        h('div', { class: 'row' }, link, h('button', { type: 'button', class: 'btn', onclick: addLink }, 'Add web page')), h('details', {}, h('summary', {}, 'Search open research'), h('div', { class: 'row checks' }, kinds.map(([, n, box]) => h('label', { class: 'check' }, box, ' ' + n))), h('div', { class: 'row' }, query, h('button', { type: 'button', class: 'btn', onclick: search }, 'Search')), h('p', { class: 'muted' }, 'Your search words are sent to the selected services.'), results)),
      error
    ], [h('span', { class: 'foot-note' }, model ? `Writing with ${describeModel(model)}` : 'No writing model connected. ', !model && h('button', { type: 'button', class: 'link', onclick: () => { dialog.close(); onSettings?.(); } }, 'Connect one')),
      h('button', { type: 'button', class: 'btn', title: 'Turns the topic text and headings into slides without AI', onclick: async e => { try { const content = [brief.topic, ...sources.map(s => s.text)].join('\n---\n'); const d = await busy(e.currentTarget, 'Creating…', () => api('/api/generate', { mode: 'outline', title: brief.topic.split('\n')[0].replace(/^#+\s*/, '').slice(0, 120), content, theme: look.theme === 'auto' ? 'studio' : look.theme })); location.href = '/editor.html?id=' + d.id; } catch (x) { error.textContent = x.message; } } }, 'Use my text as is'),
      h('button', { type: 'button', class: 'btn primary', disabled: !model, onclick: e => plan(e.currentTarget) }, 'Plan the outline')]);
    dialog.querySelector('textarea').focus();
  }
  async function plan(button) {
    error.textContent = ''; stop = new AbortController();
    try { outline = await busy(button, 'Planning…', () => api('/api/outline', { ...brief, sources }, stop.signal)); stop = null; showOutline(); }
    catch (e) { stop = null; if (e.name !== 'AbortError') error.textContent = e.message; }
  }
  function showOutline() {
    error.textContent = ''; const list = h('ol', { class: 'outline-list' });
    const move = (i, d) => { const [x] = outline.slides.splice(i, 1); outline.slides.splice(i + d, 0, x); draw(); };
    const draw = () => list.replaceChildren(...outline.slides.map((s, i) => h('li', {}, h('div', { class: 'outline-main' }, h('input', { value: s.title, maxLength: 140, 'aria-label': `Slide ${i + 1} title`, oninput: e => { s.title = e.target.value; } }), h('textarea', { value: s.message, rows: 2, maxLength: 400, 'aria-label': `Slide ${i + 1} message`, oninput: e => { s.message = e.target.value; } }), s.refs?.length ? h('span', { class: 'refs' }, 'Uses ' + s.refs.map(r => sources[+r.slice(1) - 1]?.title).filter(Boolean).join(', ')) : null),
      h('div', { class: 'outline-side' }, select(Object.entries(LAYOUT_INFO).map(([k, v]) => [k, v.name]), s.layout, v => { s.layout = v; }), h('div', {}, h('button', { type: 'button', class: 'icon', disabled: !i, 'aria-label': 'Move up', onclick: () => move(i, -1) }, '↑'), h('button', { type: 'button', class: 'icon', disabled: i === outline.slides.length - 1, 'aria-label': 'Move down', onclick: () => move(i, 1) }, '↓'), h('button', { type: 'button', class: 'icon', disabled: outline.slides.length < 2, 'aria-label': 'Remove slide', onclick: () => { outline.slides.splice(i, 1); draw(); } }, '×'))))));
    draw();
    frame(1, 'Check the story before building', [outline.notice && h('p', { class: 'form-note' }, outline.notice), field('Presentation title', h('input', { value: outline.title, maxLength: 160, oninput: e => { outline.title = e.target.value; } })), list, h('button', { type: 'button', class: 'btn', onclick: () => { outline.slides.splice(-1, 0, { title: 'New slide', message: '', layout: 'cards', refs: [] }); draw(); } }, 'Add a slide'), error],
      [h('button', { type: 'button', class: 'btn', onclick: showBrief }, 'Back'), h('span', { class: 'spacer' }), h('button', { type: 'button', class: 'btn', onclick: e => plan(e.currentTarget) }, 'Plan again'), h('button', { type: 'button', class: 'btn primary', onclick: build }, 'Build slides')]);
  }
  async function build() {
    stop = new AbortController(); const rows = outline.slides.map(s => h('li', {}, h('span', { class: 'state' }), s.title)), live = h('p', { class: 'form-note', role: 'status' }, 'Starting…');
    frame(2, 'Building your slides', [live, h('ol', { class: 'build-list' }, rows), h('p', { class: 'muted' }, model?.local ? 'Local models can take a minute or more per slide. Keep this window open.' : 'Keep this window open.')], [h('span', { class: 'spacer' }), h('button', { type: 'button', class: 'btn', onclick: () => stop?.abort() }, 'Stop')]);
    try {
      const r = await apiStream('/api/generate/deck', { brief: { ...brief, sources }, outline, images, theme: look.theme === 'auto' ? '' : look.theme, size: look.size }, e => { if (e.type === 'progress') { rows[e.index].className = 'working'; live.textContent = `Writing slide ${e.index + 1} of ${e.total}`; } if (e.type === 'slide') rows[e.index].className = 'finished'; }, stop.signal);
      stop = null; location.href = '/editor.html?id=' + r.deck.id;
    } catch (e) { const stopped = e.name === 'AbortError'; stop = null; showOutline(); error.textContent = stopped ? '' : e.message; if (stopped) toast('Stopped. Your outline is still here.'); }
  }
  document.body.append(dialog); dialog.showModal(); showBrief();
}
