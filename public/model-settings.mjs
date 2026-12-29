// Model setup: installed Ollama models, remote profiles, and what is active now.
import { h, field, toast, busy, fileSize } from './lib/dom.mjs';
import { api } from './lib/api.mjs';
export const describeModel = m => !m ? 'No model connected' : `${m.name} · ${m.local ? 'on this computer' : 'remote'}`;
const host = u => { try { return new URL(u).host; } catch { return u; } };

export function mountModelSettings(root, onChange) {
  let state, editing = null;
  const act = async (button, label, fn, done) => { try { const next = await busy(button, label, fn); if (next?.profiles) state = next; draw(); onChange?.(state); if (done) toast(done); } catch (e) { note.textContent = e.message; note.className = 'form-note error'; } };
  const note = h('p', { class: 'form-note', role: 'status' });
  const test = (id, name) => async e => { note.className = 'form-note'; note.textContent = `Testing ${name}…`; try { const r = await busy(e.currentTarget, 'Testing…', () => api('/api/models/test', { id })); note.textContent = `${name} answered in ${(r.ms / 1000).toFixed(1)} seconds.`; } catch (x) { note.className = 'form-note error'; note.textContent = x.message; } };
  const row = (id, name, detail, extra = []) => { const on = state.active?.id === id; return h('div', { class: 'model-row' + (on ? ' active' : '') }, h('div', { class: 'model-info' }, h('strong', {}, name), h('span', {}, detail)), h('div', { class: 'model-actions' }, on ? h('span', { class: 'model-active' }, 'Active') : h('button', { type: 'button', class: 'btn small', onclick: e => act(e.currentTarget, 'Switching…', () => api('/api/models/select', { id }), `${name} is now active.`) }, 'Use'), h('button', { type: 'button', class: 'btn small', onclick: test(id, name) }, 'Test'), ...extra)); };
  function form() {
    const p = editing || {}, name = h('input', { value: p.name || '', maxLength: 80, placeholder: 'My provider' }), url = h('input', { type: 'url', value: p.baseUrl || '', required: true, placeholder: 'https://api.example.com/v1' }), model = h('input', { value: p.model || '', required: true, placeholder: 'Exact model name' }), key = h('input', { type: 'password', autocomplete: 'off', placeholder: p.hasKey ? 'Saved. Leave blank to keep it.' : 'Leave blank if none is needed' }), remove = h('input', { type: 'checkbox' });
    const where = { encrypted: 'Keys are encrypted and kept in your private storage. They are never sent back to this browser.', windows: 'Keys are encrypted by Windows for your user account. They are never shown again.', session: 'Keys stay in memory and are forgotten when the app stops.' }[state.keyStorage];
    return h('form', { class: 'model-form', onsubmit: e => { e.preventDefault(); act(e.submitter, 'Saving…', async () => { const r = await api('/api/models/save', { id: p.id, name: name.value, baseUrl: url.value, model: model.value, apiKey: key.value, removeKey: remove.checked, select: !p.id }); editing = null; return r; }, 'Profile saved. Use Test to check the connection.'); } },
      h('h3', {}, p.id ? `Edit ${p.name}` : 'Add a remote provider'), h('p', { class: 'muted' }, 'Works with services that offer an OpenAI-compatible chat API. Your topic and source text are sent to that service.'),
      h('div', { class: 'form-grid' }, field('Name', name), field('Model', model), field('API address', url), field('API key', key, where)), p.hasKey && h('label', { class: 'check' }, remove, ' Remove the saved key'),
      h('div', { class: 'form-actions' }, h('button', { class: 'btn primary', type: 'submit' }, p.id ? 'Save changes' : 'Add provider'), p.id && h('button', { class: 'btn', type: 'button', onclick: () => { editing = null; draw(); } }, 'Cancel')));
  }
  function draw() {
    const { ollama, profiles, active, hosted } = state;
    root.replaceChildren(
      h('div', { class: 'active-model ' + (active?.ready ? 'ready' : '') }, h('span', { class: 'dot' }), h('div', {}, h('strong', {}, active ? active.name : 'No writing model connected'), h('span', {}, active ? active.local ? 'Runs on this computer. Your text does not leave it.' : `Remote. Text is sent to ${host(active.baseUrl)}.` : hosted ? 'Add a remote provider below. Outlines and starting points work without one.' : 'Start Ollama or add a provider. Outlines and starting points work without one.'))),
      h('div', { class: 'section-row' }, h('h3', {}, 'On this computer (Ollama)'), !hosted && h('button', { type: 'button', class: 'btn small', onclick: e => act(e.currentTarget, 'Checking…', () => api('/api/models')) }, 'Refresh')),
      ollama.message && h('p', { class: 'muted' }, ollama.message),
      ...ollama.models.map(m => row('ollama:' + m.name, m.name, [m.parameters && `${m.parameters} parameters`, m.quantization, fileSize(m.size)].filter(Boolean).join(' · '))),
      !hosted && h('p', { class: 'muted' }, 'Local models have no usage fee, but speed and quality depend on this computer’s memory and graphics card.'),
      h('div', { class: 'section-row' }, h('h3', {}, 'Remote providers')), !profiles.length && h('p', { class: 'muted' }, 'None added. Each provider sets its own prices, limits and terms.'),
      ...profiles.map(p => row(p.id, p.name, `${p.model} · ${host(p.baseUrl)}${p.hasKey ? ' · key saved' : ''}`, [h('button', { type: 'button', class: 'btn small', onclick: () => { editing = p; draw(); root.querySelector('.model-form input').focus(); } }, 'Edit'), h('button', { type: 'button', class: 'btn small danger', onclick: e => confirm(`Remove “${p.name}” and its saved key?`) && act(e.currentTarget, 'Removing…', () => api('/api/models/remove', { id: p.id }), 'Profile removed.') }, 'Remove')])),
      note, form());
  }
  return { async refresh() { root.replaceChildren(h('p', { class: 'muted' }, 'Checking models…')); try { state = await api('/api/models'); draw(); onChange?.(state); } catch (e) { root.replaceChildren(h('p', { class: 'form-note error' }, e.message)); } } };
}
