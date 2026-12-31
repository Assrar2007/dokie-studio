import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeDeck, makeSlide, outlineToDeck, reviewDeck, scene, LAYOUTS, THEMES, SCHEMA } from '../public/lib/model.mjs';
import { sceneHtml } from '../public/lib/draw.mjs';
import { STARTERS, starterDeck } from '../public/lib/starters.mjs';
import { exampleDeck } from '../public/lib/seed.mjs';
import { stressDeck } from './fixtures.mjs';
import { readFile } from 'node:fs/promises';
const catalog = JSON.parse(await readFile(new URL('../public/assets/catalog.json', import.meta.url), 'utf8')), errors = d => reviewDeck(d).filter(x => x.level === 'error').map(x => `${x.slide + 1} ${d.slides[x.slide].layout}: ${x.message}`);

test('unchecked points stay with the slide through saving', () => { const d = normalizeDeck({ schema: 2, title: 'T', slides: [{ title: 'A', flags: ['Check 40'] }, { title: 'B' }] }), again = normalizeDeck(JSON.parse(JSON.stringify(d))); assert.deepEqual(again.slides[0].flags, ['Check 40']); assert.equal(again.slides[1].flags, undefined); });
test('a deck from the previous version keeps its text, image and look', () => {
  const old = { id: 'old', title: 'Old', theme: 'forest', slides: [{ id: 'a', layout: 'cards', title: 'Kept', subtitle: 'Sub', blocks: [{ title: 'One', body: 'Two' }], takeaway: 'T', sources: ['Src'], notes: 'N', background: '/assets/campus.png' }] };
  const d = normalizeDeck(old), s = d.slides[0]; assert.equal(d.schema, SCHEMA); assert.equal(d.id, 'old'); assert.equal(s.surface, 'photo'); assert.equal(d.typography, 'classic');
  for (const k of ['id', 'title', 'subtitle', 'takeaway', 'notes', 'background']) assert.equal(s[k], old.slides[0][k]); assert.equal(s.blocks[0].body, 'Two');
});
test('saving and opening a deck changes nothing', () => { for (const s of STARTERS) { const d = normalizeDeck(starterDeck(s.id)), { updatedAt: a, ...x } = normalizeDeck(JSON.parse(JSON.stringify(d))), { updatedAt: b, ...y } = d; assert.deepEqual(x, y); } });
test('text is escaped and outside images are refused', () => {
  const d = normalizeDeck({ schema: SCHEMA, slides: [makeSlide({ title: '<img src=x onerror=alert(1)>', background: 'https://evil.example/x.png' })] }); assert.equal(d.slides[0].background, '');
  const html = sceneHtml(scene(d.slides[0], d)); assert.ok(!html.includes('<img src=x')); assert.ok(html.includes('&lt;img'));
});
test('starting points and the sample have no layout errors at any size', () => { for (const size of ['16:9', '4:3']) for (const d of [...STARTERS.map(s => starterDeck(s.id)), exampleDeck(catalog)]) assert.deepEqual(errors(normalizeDeck({ ...d, size })), [], `${d.title} at ${size}`); });
test('every layout holds its full capacity without spilling, in every theme', () => { for (const theme of Object.keys(THEMES)) assert.deepEqual(errors({ ...stressDeck('16:9'), theme }), [], theme); });
test('the check reports crowding, and text that cannot fit', () => { const d = size => normalizeDeck({ schema: SCHEMA, size, slides: [makeSlide({ layout: 'cards', title: 'x', blocks: Array.from({ length: 6 }, () => ({ title: 'Long heading here', body: 'word '.repeat(130) })) })] }); assert.ok(reviewDeck(d('16:9')).some(x => x.type === 'crowded')); assert.ok(errors(d('4:3')).length); });
test('pasted text becomes slides without a model', () => { const d = outlineToDeck('# First\n- a\n- b\n---\n# Second\nbody', 'Title', 'studio'); assert.ok(d.slides.length >= 2); assert.ok(d.slides.every(s => LAYOUTS.includes(s.layout))); });
