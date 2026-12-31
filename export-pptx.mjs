// Editable PowerPoint export. Geometry, fonts and sizes come from the same scene as the editor.
import path from 'node:path';
import JSZip from 'jszip';
import PptxGenJS from './server-deps.cjs';
import { scene, SIZES } from './public/lib/model.mjs';

const inch = px => px / 96, hex = c => c.slice(1).toUpperCase();
export function imageSize(b) {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (b[0] === 0xff && b[1] === 0xd8) for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1]; if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) };
    i += m === 0xff || m >= 0xd0 && m <= 0xd9 ? 1 + (m !== 0xff) : 2 + b.readUInt16BE(i + 2);
  }
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') {
    const t = b.toString('latin1', 12, 16);
    if (t === 'VP8X') return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
    if (t === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
    if (t === 'VP8L') { const v = b.readUInt32LE(21); return { w: 1 + (v & 0x3fff), h: 1 + (v >>> 14 & 0x3fff) }; }
  }
  return null;
}
function addNode(pptx, slide, n, images) {
  const box = { x: inch(n.x), y: inch(n.y), w: inch(n.w), h: inch(n.h) };
  const fill = c => ({ color: hex(c), transparency: Math.round((1 - (n.opacity ?? 1)) * 100) });
  if (n.kind === 'image') {
    const img = images.get(n.src);
    if (!img) return void slide.addText('Image missing', { ...box, align: 'center', valign: 'middle', fontSize: 16, color: '1F2937', fill: { color: 'C9CED6' } });
    // Passing the natural size lets the crop keep the picture's proportions.
    return void slide.addImage({ data: img.data, ...box, w: inch(img.w), h: inch(img.h), sizing: { type: 'cover', w: box.w, h: box.h }, altText: n.alt || 'Slide image' });
  }
  if (n.kind === 'rect') return void slide.addShape(pptx.ShapeType.rect, { ...box, fill: fill(n.fill), line: { type: 'none' } });
  if (n.kind === 'ellipse') return void slide.addShape(pptx.ShapeType.ellipse, { ...box, fill: fill(n.fill), line: n.stroke ? { color: hex(n.stroke), width: 1.1 } : { type: 'none' } });
  if (n.kind === 'path') return void slide.addShape(pptx.ShapeType.custGeom, { ...box, fill: fill(n.fill), line: { type: 'none' }, points: n.d.map(([op, ...v]) => { const p = v.map(inch); return op === 'Z' ? { close: true } : op === 'C' ? { x: p[4], y: p[5], curve: { type: 'cubic', x1: p[0], y1: p[1], x2: p[2], y2: p[3] } } : { x: p[0], y: p[1], ...(op === 'M' ? { moveTo: true } : {}) }; }) });
  if (n.kind === 'line') return void slide.addShape(pptx.ShapeType.line, { x: inch(Math.min(n.x, n.x2)), y: inch(Math.min(n.y, n.y2)), w: inch(Math.abs(n.x2 - n.x)), h: inch(Math.abs(n.y2 - n.y)), flipV: (n.x2 - n.x) * (n.y2 - n.y) < 0, line: { color: hex(n.color), width: (n.width || 2) * .75 } });
  slide.addText(n.text, { ...box, fontFace: n.font, fontSize: +(n.size * .75).toFixed(2), bold: n.bold, color: hex(n.color), align: n.align || 'left', valign: n.valign || 'top', margin: 0, wrap: true, fit: 'none', lineSpacing: +(n.size * n.lh * .75).toFixed(2), paraSpaceAfter: 0, paraSpaceBefore: 0, ...(n.track ? { charSpacing: n.track * .75 } : {}) });
}
export async function buildPptx(deck, readImage) {
  const pptx = new PptxGenJS(), size = SIZES[deck.size] || SIZES['16:9'], images = new Map(), missing = [];
  pptx.defineLayout({ name: 'STUDIO', width: size.w / 96, height: size.h / 96 }); pptx.layout = 'STUDIO';
  pptx.author = 'Deck Studio'; pptx.company = ''; pptx.title = deck.title;
  const scenes = deck.slides.map(s => scene(s, deck));
  for (const src of new Set(scenes.flat().filter(n => n.kind === 'image').map(n => n.src))) {
    try { const b = await readImage(src), dim = imageSize(b) || size, ext = path.extname(src).slice(1).toLowerCase().replace('jpg', 'jpeg'); images.set(src, { ...dim, data: `image/${ext};base64,${b.toString('base64')}` }); }
    catch { missing.push(src); }
  }
  deck.slides.forEach((s, i) => {
    const slide = pptx.addSlide(), [base, ...nodes] = scenes[i]; slide.background = { color: hex(base.fill) };
    for (const n of nodes) addNode(pptx, slide, n, images);
    const refs = [...new Set(s.blocks.map(b => b.ref).filter(Boolean))].map(id => deck.references.find(r => r.id === id)).filter(Boolean).map(r => `${r.title}${r.url ? ' ' + r.url : ''}`);
    slide.addNotes([s.notes, s.sources.length ? 'Sources:\n' + s.sources.join('\n') : '', refs.length ? 'References:\n' + refs.join('\n') : '', ...s.blocks.filter(b => b.answer).map(b => `${b.title}\nAnswer: ${b.answer}`)].filter(Boolean).join('\n\n'));
  });
  let buf = await pptx.write({ outputType: 'nodebuffer' });
  const zip = await JSZip.loadAsync(buf);
  for (let i = 1; i <= deck.slides.length; i++) {
    const name = `ppt/slides/slide${i}.xml`; let xml = await zip.file(name).async('string');
    if (deck.motion !== 'none') xml = xml.replace(/(<p:extLst\b|<\/p:sld>)/, '<p:transition spd="med"><p:fade/></p:transition>$1');
    zip.file(name, xml);
  }
  buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  return { buf, missing };
}
