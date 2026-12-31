import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { buildPptx } from '../export-pptx.mjs';
import { buildHtml } from '../export-html.mjs';
import { normalizeDeck, scene } from '../public/lib/model.mjs';
import { stressDeck } from './fixtures.mjs';
const read = u => readFile(new URL('../public' + u, import.meta.url)), words = s => s.replace(/\s+/g, ' ').trim();
const deck = stressDeck('16:9'); deck.slides.forEach((s, i) => { s.notes = `Say number ${i + 1} & more`; });
const unescape = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, '&');

test('PowerPoint keeps every line of text editable, with notes', async () => {
  const { buf, missing } = await buildPptx(deck, read), zip = await JSZip.loadAsync(buf); assert.deepEqual(missing, []);
  for (const [i, s] of deck.slides.entries()) {
    const xml = await zip.file(`ppt/slides/slide${i + 1}.xml`).async('string'), found = words(unescape([...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map(m => m[1]).join(' ')));
    for (const n of scene(s, deck).filter(n => n.kind === 'text')) for (const l of n.lines || [n.text]) assert.ok(found.includes(words(l)), `${s.layout}: ${l}`);
    assert.match(await zip.file(`ppt/notesSlides/notesSlide${i + 1}.xml`).async('string'), new RegExp(`Say number ${i + 1} &amp; more`));
  }
});
test('web export is one file with the same text and no outside requests', async () => {
  const html = await buildHtml(deck, read); assert.ok(!/(src|href)="(?!data:|#)/.test(html)); assert.ok(!/url\((?!["']?data:)/.test(html)); assert.ok(html.includes('data:image/'));
  const text = words(unescape(html.replace(/<[^>]+>/g, ' '))); for (const s of deck.slides) assert.ok(text.includes('Neighbourhood repair'), s.layout);
});
test('a missing picture is reported and does not stop the export', async () => {
  const d = normalizeDeck({ ...deck, slides: [{ ...deck.slides[0], background: '/uploads/gone.png', surface: 'photo' }] }), gone = async () => { throw Object.assign(new Error('x'), { code: 'ENOENT' }); };
  assert.equal((await buildPptx(d, gone)).missing.length, 1); const lost = []; assert.ok((await buildHtml(d, gone, lost)).length > 1000); assert.equal(lost.length, 1);
});
test('4:3 decks export at 4:3', async () => { const { buf } = await buildPptx(stressDeck('4:3'), read), x = await (await JSZip.loadAsync(buf)).file('ppt/presentation.xml').async('string'), [, w, h] = x.match(/sldSz cx="(\d+)" cy="(\d+)"/); assert.ok(Math.abs(w / h - 4 / 3) < .001); });
