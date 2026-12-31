import test from 'node:test';
import assert from 'node:assert/strict';
import { arrange, assemble, buildDeck, cleanBrief, planOutline, quotations, refineSlide } from '../generate.mjs';
import { makeSlide } from '../public/lib/model.mjs';
import { isPrivateAddress, publicRequest } from '../net-guard.mjs';
import { parseJson } from '../providers.mjs';
const source = { title: 'Report', url: 'https://example.org/r', text: 'The programme repaired 1,130 items by December 2024. "I came to fix a radio," said Anita Rowe.' };
const plan = n => ({ title: 'Plan', theme: 'coast', slides: Array.from({ length: n }, (_, i) => ({ title: `Point ${'abcdefghijkl'[i]}`, message: 'A message', layout: 'cards', refs: ['S1', 'S9'] })) });
const slide = (more = {}) => ({ subtitle: 'Sub', takeaway: 'Take', notes: 'Say this.', blocks: [{ title: 'One', body: 'First idea.', ref: 'S1' }, { title: 'Two', body: 'Second idea.' }, { title: 'Three', body: 'Third idea.' }], ...more });

test('a rewrite that invents figures is retried, then flagged without a source credit', async () => { const cur = { id: 'a', layout: 'cards', title: 'Rates', sources: ['Report'], blocks: [{ title: 'Fixed', body: '68% on the day', ref: 'S1' }, { title: 'Parts', body: '19% later', ref: 'S1' }] }, reply = n => ({ layout: 'cards', title: 'Rates', subtitle: '', takeaway: '', notes: '', blocks: [{ title: 'Fixed', body: n + '% on the day' }, { title: 'Parts', body: '19% later' }] }); let calls = 0; const good = await refineSlide({ slide: cur, instruction: 'Shorter' }, { ask: async () => reply(calls++ ? 68 : 25) }); assert.equal(calls, 2); assert.deepEqual(good.warnings, []); assert.deepEqual(good.slide.sources, ['Report']); const bad = await refineSlide({ slide: cur, instruction: 'Shorter' }, { ask: async () => reply(25) }); assert.match(bad.slide.flags[0], /25/); assert.deepEqual(bad.slide.sources, []); assert.equal(bad.slide.blocks[0].ref, undefined); });
test('a rewrite keeps the slide title and drops step prefixes', async () => { const cur = { id: 'a', layout: 'cards', title: 'Build trust early', blocks: [{ title: 'x', body: 'y' }, { title: 'z', body: 'w' }] }; const x = await refineSlide({ slide: cur, instruction: 'Make it a process', deck: { title: 'New managers' } }, { ask: async () => ({ layout: 'flow', title: 'New managers', subtitle: '', takeaway: '', notes: '', blocks: [{ title: 'Step 1: Listen', body: 'b' }, { title: 'Step 2 - Act', body: 'b' }, { title: 'Review', body: 'b' }] }) }); assert.equal(x.slide.title, 'Build trust early'); assert.deepEqual(x.slide.blocks.map(b => b.title), ['Listen', 'Act', 'Review']); });
test('outlines open, close and never repeat a layout back to back', async () => {
  const o = await planOutline({ topic: 'T', count: 8, sources: [source] }, { ask: async () => plan(8) }), l = o.slides.map(s => s.layout);
  assert.equal(l[0], 'hero'); assert.equal(l.at(-1), 'closing'); l.slice(1).forEach((x, i) => assert.notEqual(x, l[i])); assert.deepEqual(o.slides[1].refs, ['S1']);
});
test('numbering and empty titles from the model are cleaned up', async () => { const o = await planOutline({ topic: 'T', count: 3 }, { ask: async () => ({ title: 'Slide 1: Introduction', slides: [{ title: 'Slide 1: Repairs save money', layout: 'hero' }, { title: '2', layout: 'cards' }, { title: 'End', layout: 'closing' }] }) }); assert.equal(o.title, 'Repairs save money'); assert.equal(o.slides[0].title, 'Repairs save money'); });
test('evidence layouts need sources', () => { const l = arrange([{ title: 'a' }, { title: 'b', layout: 'metrics' }, { title: 'c', layout: 'quote' }, { title: 'd' }], 4, false).map(x => x.layout); assert.ok(!l.includes('metrics') && !l.includes('quote')); });
test('invented figures are reported and lose their source credit', () => {
  const b = cleanBrief({ topic: 'T', sources: [source] }), p = { layout: 'cards', title: 'Growth', message: 'm', refs: ['S1'] };
  const bad = assemble(slide({ blocks: [{ title: 'Rise', body: 'Repairs rose 84% this year.', ref: 'S1' }, { title: 'b', body: 'c' }] }), p, b); assert.match(bad.problems.join(), /84%/); assert.deepEqual(bad.slide.sources, []);
  const good = assemble(slide({ blocks: [{ title: 'Total', body: 'It repaired 1,130 items.', ref: 'S1' }, { title: 'b', body: 'c' }] }), p, b); assert.deepEqual(good.problems, []); assert.match(good.slide.sources[0], /Report \(example\.org\)/);
});
test('a made-up quotation is replaced by the planned message', async () => {
  const o = { title: 'x', slides: [{ title: 'Open', layout: 'hero' }, { title: 'Voice', message: 'People stay.', layout: 'quote', refs: ['S1'] }, { title: 'End', layout: 'closing' }] };
  const { deck, warnings } = await buildDeck({ topic: 'T', sources: [source] }, o, { ask: async ({ schema }) => slide({ blocks: schema.properties.blocks?.maxItems === 1 ? [{ title: 'Anita Rowe', body: 'This changed my whole life.' }] : slide().blocks }) });
  assert.equal(deck.slides[1].layout, 'editorial'); assert.ok(warnings.some(w => w.slide === 1)); assert.ok(!JSON.stringify(deck).includes('whole life'));
});
test('derived numbers, echoes of the title and quote choices are controlled', () => {
  const b = cleanBrief({ topic: 'T', sources: [source] }), r = assemble(slide({ subtitle: 'growth!', blocks: [{ title: 'Train', body: 'Grow the team to 40 people.' }, { title: 'b', body: 'c' }] }), { layout: 'cards', title: 'Growth', message: '' }, b);
  assert.match(r.problems.join(), /40/); assert.equal(r.slide.subtitle, ''); assert.deepEqual(quotations([source]), ['I came to fix a radio']);
});
test('one unreadable answer keeps the rest of the deck; a lost connection stops it', async () => {
  let n = 0; const o = { title: 'x', slides: plan(4).slides }, bad = code => async () => { if (n++ === 1) throw Object.assign(new Error('no'), { code }); return slide(); };
  const r = await buildDeck({ topic: 'T' }, o, { ask: bad('BAD_OUTPUT') }); assert.equal(r.deck.slides.length, 4); assert.ok(r.warnings.some(w => w.slide === 1)); n = 0; await assert.rejects(buildDeck({ topic: 'T' }, o, { ask: bad('PROVIDER') }));
});
test('rewriting a slide keeps its identity, image and references', async () => {
  const s = makeSlide({ id: 'keep', layout: 'cards', title: 'Old', background: '/assets/campus.png', surface: 'ink', blocks: [{ title: 'A', body: 'b', ref: 'S1' }, { title: 'C', body: 'd' }], sources: ['Report'] });
  const r = await refineSlide({ slide: s, instruction: 'shorter' }, { ask: async () => ({ layout: 'cards', title: 'New', subtitle: '', takeaway: 'Repairs keep growing', notes: '', blocks: [{ title: 'A', body: 'b' }, { title: 'C', body: 'd' }] }) });
  assert.equal(r.slide.id, 'keep'); assert.equal(r.slide.background, s.background); assert.equal(r.slide.surface, 'ink'); assert.equal(r.slide.blocks[0].ref, 'S1'); assert.deepEqual(r.slide.sources, ['Report']); assert.deepEqual(r.warnings, []);
});
test('model answers are read from fences and thinking text', () => { assert.deepEqual(parseJson('<think>hm {</think>```json\n{"a":1}\n```'), { a: 1 }); assert.throws(() => parseJson('sorry'), { code: 'BAD_OUTPUT' }); });
test('private addresses are recognised and refused', async () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.0.4', '169.254.169.254', '100.64.0.1', '::1', 'fe80::1', '::ffff:7f00:1', '::ffff:10.0.0.1', '0.0.0.0', 'bad']) assert.ok(isPrivateAddress(ip), ip); for (const ip of ['8.8.8.8', '2606:4700::1111']) assert.ok(!isPrivateAddress(ip), ip);
  for (const u of ['http://127.0.0.1:1/', 'http://[::1]/', 'http://localhost/', 'http://2130706433/']) await assert.rejects(publicRequest(u), { code: 'EPRIVATE' }, u); await assert.rejects(publicRequest('file:///c:/x'));
});
