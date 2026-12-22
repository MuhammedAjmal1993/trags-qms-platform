import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { fillPptx, readNames, slidesOf, textWidth, type FillData } from '../../src/lib/pptxfill';

const PT = 12700;
const shape = (id: number, name: string, [x, y, w, h]: number[], body = '', fill = '1F5BE0', geom = '<a:prstGeom prst="roundRect"><a:avLst/></a:prstGeom>') =>
  `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"></p:cNvPr><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${Math.round(x * PT)}" y="${Math.round(y * PT)}"/><a:ext cx="${Math.round(w * PT)}" cy="${Math.round(h * PT)}"/></a:xfrm>${geom}<a:solidFill><a:srgbClr val="${fill}"/></a:solidFill></p:spPr>${body}</p:sp>`;
const words = (...runs: string[]) => `<p:txBody><a:bodyPr wrap="square" lIns="0" anchor="t"><a:normAutofit/></a:bodyPr><a:lstStyle/><a:p><a:pPr algn="l"/>${runs.map((t, i) => `<a:r><a:rPr lang="en-US" sz="1200" b="${i ? 0 : 1}"><a:solidFill><a:srgbClr val="0F1F3D"/></a:solidFill><a:latin typeface="Inter"/></a:rPr><a:t>${t}</a:t></a:r>`).join('')}</a:p></p:txBody>`;
const pic = (id: number, name: string, [x, y, w, h]: number[]) => `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="${name}"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/></p:blipFill><p:spPr><a:xfrm><a:off x="${Math.round(x * PT)}" y="${Math.round(y * PT)}"/><a:ext cx="${Math.round(w * PT)}" cy="${Math.round(h * PT)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
const deck = (...shapes: string[]) => zipSync({
  'ppt/presentation.xml': strToU8('<p:presentation><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/></p:presentation>'),
  'ppt/_rels/presentation.xml.rels': strToU8('<Relationships><Relationship Id="rId1" Type="slide" Target="slides/slide1.xml"/></Relationships>'),
  'ppt/slides/slide1.xml': strToU8(`<p:sld><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="F2F4F8"/></a:solidFill></p:bgPr></p:bg><p:spTree>${shapes.join('')}</p:spTree></p:cSld></p:sld>`),
  'ppt/slides/_rels/slide1.xml.rels': strToU8('<Relationships><Relationship Id="rId9" Type="notes" Target="../notesSlides/notesSlide1.xml"/></Relationships>'),
  'ppt/notesSlides/notesSlide1.xml': strToU8(`<p:notes><p:sp><p:nvSpPr><p:cNvPr id="2" name="n"/><p:cNvSpPr/><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/>${words('Old notes')}</p:sp></p:notes>`),
});
const xml = (f: Uint8Array, p = 'ppt/slides/slide1.xml') => strFromU8(unzipSync(f)[p]);
const fill = (shapes: string[], d: Partial<FillData>) => fillPptx(deck(...shapes), { text: {}, values: {}, donuts: {}, notes: {}, ...d });
const box = (x: string, name: string) => { const s = [...x.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map((m) => m[0]).find((m) => m.includes(`name="${name}"`)); if (!s) return null; const g = s.match(/<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"/)!; return g.slice(1).map((v) => Math.round(Number(v) / PT * 10) / 10); };

test('text is replaced; font, size and colour stay', () => {
  const x = xml(fill([shape(2, 't:a', [0, 0, 300, 20], words('Sample'))], { text: { a: 'New' } }).file);
  assert.match(x, /<a:rPr lang="en-US" sz="1200" b="1"><a:solidFill><a:srgbClr val="0F1F3D"\/><\/a:solidFill><a:latin typeface="Inter"\/><\/a:rPr><a:t>New<\/a:t>/);
  assert.ok(!x.includes('Sample'));
});
test('special characters and Arabic text survive', () => {
  const t = 'E&I <2> "a" قطر'; const f = fill([shape(2, 't:a', [0, 0, 300, 20], words('S'))], { text: { a: t } }).file;
  assert.match(xml(f), /<a:t>E&amp;I &lt;2&gt; "a" قطر<\/a:t>/); assert.equal(slidesOf(f)[0].shapes[0].text!.runs[0].text, t);
});
test('a text in two styles keeps both; extra pieces that PowerPoint made are removed', () => {
  const x = xml(fill([shape(2, 't:a', [0, 0, 300, 20], words('Bold:', ' normal', ' x'))], { text: { a: ['Criticality:', ' 0 High'] } }).file);
  assert.deepEqual([...x.matchAll(/<a:t>([^<]*)/g)].map((m) => m[1]), ['Criticality:', ' 0 High']);
});
test('an empty text removes its shape and the marker that belongs to it', () => {
  const x = xml(fill([shape(2, 't:row.1', [0, 0, 90, 20], words('S')), shape(3, 'x:row.1', [0, 0, 9, 9]), shape(4, 't:row.2', [0, 0, 90, 20], words('S')), shape(5, 'x:row.2', [0, 0, 9, 9])], { text: { 'row.1': 'One', 'row.2': '' } }).file);
  assert.ok(x.includes('name="x:row.1"')); assert.ok(!x.includes('row.2'));
});
const bars = [1, 2, 3].map((i) => shape(i + 1, `b:tr:up:v${i}`, [i * 40, 100, 30, 200]));
test('standing bars share one base line and one scale', () => {
  const x = xml(fill([...bars], { values: { v1: 50, v2: 100, v3: 0 } }).file);
  assert.deepEqual(box(x, 'b:tr:up:v1'), [40, 200, 30, 100]); assert.deepEqual(box(x, 'b:tr:up:v2'), [80, 100, 30, 200]); assert.equal(box(x, 'b:tr:up:v3'), null);
});
test('a missing value draws no bar; a very small one stays visible', () => {
  const x = xml(fill([shape(2, 'b:g:right:a', [10, 0, 200, 13]), shape(3, 'b:g:right:b', [10, 20, 200, 13]), shape(4, 'b:g:right:c', [10, 40, 200, 13])], { values: { a: null, b: 1, c: 100000 } }).file);
  assert.equal(box(x, 'b:g:right:a'), null); assert.deepEqual(box(x, 'b:g:right:b'), [10, 20, 2, 13]);
});
test('a value label follows the end of its bar', () => {
  const s = [shape(2, 'b:g:right:a', [10, 0, 200, 13]), shape(3, 'b:g:right:b', [10, 20, 200, 13]), shape(4, 't:a.n @a', [218, 0, 20, 13], words('9')), shape(5, 'b:u:up:c', [0, 100, 30, 200]), shape(6, 't:c.n @c', [0, 80, 30, 16], words('9')), shape(7, 't:z.n @z', [218, 60, 20, 13], words('9')), shape(8, 'b:g:right:z', [10, 60, 200, 13])];
  const x = xml(fill(s, { values: { a: 5, b: 10, c: 4, z: 0 }, text: { 'a.n': '5', 'c.n': '4', 'z.n': '0' } }).file);
  assert.equal(box(x, 't:a.n @a')![0], 118); assert.equal(box(x, 't:c.n @c')![1], 80); assert.equal(box(x, 't:z.n @z')![0], 18);
});
test('stacked bars: parts end to end, the longest stack has the full length', () => {
  const st = (n: number, y: number) => ['p', 'q'].map((k, i) => shape(n * 10 + i, `s:g:right:r${n}:r${n}.${k}`, [100 + i * 50, y, 50, 16]));
  const x = xml(fill([...st(1, 0), ...st(2, 20)], { values: { 'r1.p': 1, 'r1.q': 4, 'r2.p': 0, 'r2.q': 2 } }).file);
  assert.deepEqual(box(x, 's:g:right:r1:r1.p')!.slice(0, 3), [100, 0, 20]); assert.deepEqual(box(x, 's:g:right:r1:r1.q')!.slice(0, 3), [120, 0, 80]);
  assert.equal(box(x, 's:g:right:r2:r2.p'), null); assert.deepEqual(box(x, 's:g:right:r2:r2.q')!.slice(0, 3), [100, 20, 40]);
});
test('a ring is drawn from the values in the colours of its legend, and has unique shape numbers', () => {
  const x = xml(fill([pic(2, 'd:k', [0, 0, 110, 110]), shape(3, 'x:k.1', [0, 0, 9, 9], '', 'AA0000'), shape(4, 'x:k.2', [0, 0, 9, 9], '', '00BB00'), shape(5, 't:k.1', [0, 0, 90, 20], words('S')), shape(6, 't:k.2', [0, 0, 90, 20], words('S'))], { donuts: { k: [3, 1] }, text: { 'k.1': 'A 3', 'k.2': 'B 1' } }).file);
  assert.ok(!x.includes('<p:pic>')); const rings = [...x.matchAll(/<a:custGeom>[\s\S]*?<\/a:custGeom><a:solidFill><a:srgbClr val="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(rings, ['AA0000', '00BB00']);
  const ids = [...x.matchAll(/<p:cNvPr id="(\d+)"/g)].map((m) => m[1]); assert.equal(new Set(ids).size, ids.length);
  assert.ok(slidesOf(fill([pic(2, 'd:k', [0, 0, 110, 110]), shape(3, 'x:k.1', [0, 0, 9, 9])], { donuts: { k: [5] } }).file)[0].shapes.length >= 1);
});
test('names are checked both ways', () => {
  const r = fill([shape(2, 't:mystery', [0, 0, 90, 20], words('S')), shape(3, 'Shape 1', [0, 0, 9, 9])], { text: { a: 'x' }, values: { v: 1 } });
  assert.deepEqual(r.unknown, ['mystery']); assert.deepEqual(r.missing.sort(), ['a', 'v']); assert.ok(xml(r.file).includes('name="Shape 1"'));
});
test('names of a master can be read', () => assert.deepEqual(readNames(deck(shape(2, 't:a', [0, 0, 1, 1]), shape(3, 'Shape 1', [0, 0, 1, 1]), shape(4, 'b:g:up:v', [0, 0, 1, 1]))), ['b:g:up:v', 't:a']));
test('a master with grouped shapes is refused with a clear message', () => assert.throws(() => fill(['<p:grpSp><p:nvGrpSpPr/></p:grpSp>'], {}), /slide 1.*grouped/i));
test('a file that is not a PowerPoint is refused', () => assert.throws(() => fillPptx(strToU8('hello'), { text: {}, values: {}, donuts: {}, notes: {} }), /not a PowerPoint/i));
test('speaker notes are replaced', () => { const f = fill([], { notes: { 1: 'New notes' } }).file; const n = xml(f, 'ppt/notesSlides/notesSlide1.xml'); assert.ok(n.includes('New notes') && !n.includes('Old notes')); });
test('a text too long for its box is cut with "…" and never leaves the box', () => {
  const long = 'Material control surveillance at the tank farm with a very long description that cannot fit';
  const one = xml(fill([shape(2, 't:a', [0, 0, 180, 17], words('S'))], { text: { a: long } }).file).match(/<a:t>([^<]*)/)![1];
  assert.ok(one.endsWith('…') && one.length < 34 && one.length > 14, one);
  const two = xml(fill([shape(2, 't:a', [0, 0, 180, 33], words('S'))], { text: { a: long } }).file).match(/<a:t>([^<]*)/)![1];
  assert.ok(two.endsWith('…') && two.length > one.length + 15, two);
  assert.equal(xml(fill([shape(2, 't:a', [0, 0, 60, 17], words('S'))], { text: { a: 'Unbreakablelongword' } }).file).match(/<a:t>([^<]*)/)![1].at(-1), '…');
  assert.equal(xml(fill([shape(2, 't:a', [0, 0, 180, 17], words('S'))], { text: { a: 'E&I Work' } }).file).match(/<a:t>([^<]*)/)![1], 'E&amp;I Work');
});
test('the slides can be read for the screen preview', () => {
  const s = slidesOf(deck(shape(2, 't:a', [10, 20, 300, 40], words('Hi')))); 
  assert.equal(s[0].background, '#F2F4F8'); assert.deepEqual([s[0].width, s[0].height], [960, 540]);
  const a = s[0].shapes[0]; assert.deepEqual([a.x, a.y, a.w, a.h, a.fill], [10, 20, 300, 40, '#1F5BE0']); assert.deepEqual([a.text!.runs[0].size, a.text!.runs[0].bold, a.text!.runs[0].color, a.text!.align], [12, true, '#0F1F3D', 'left']);
});
const pill = (t: string) => `<p:txBody><a:bodyPr wrap="none" lIns="0" rIns="0" anchor="ctr"/><a:p><a:pPr algn="ctr"/><a:r><a:rPr sz="1200" b="1"/><a:t>${t}</a:t></a:r></a:p></p:txBody>`;
test('a tag grows and shrinks with its text and keeps its right edge', () => {
  const x = xml(fill([shape(2, 't:a', [600, 0, 100, 20], pill('S')), shape(3, 't:b', [600, 30, 100, 20], pill('S'))], { text: { a: 'Welding = Oct · Awards = Sep (Nov pending)', b: 'Nov' } }).file);
  const a = box(x, 't:a')!, b = box(x, 't:b')!; assert.ok(a[2] > 240 && a[2] < 320, String(a)); assert.ok(b[2] > 35 && b[2] < 60, String(b)); assert.ok(Math.abs(a[0] + a[2] - 700) < 0.2 && Math.abs(b[0] + b[2] - 700) < 0.2);
});
test('a text that fits by the real letter widths is not cut', () => {
  assert.match(xml(fill([shape(2, 't:a', [0, 0, 141.3, 17.6], words('S').replace('b="1"', 'b="0"'))], { text: { a: '11 audit · 18 operational' } }).file), /18 operational</);
});
test('short bars keep the small corner radius of the master', () => {
  const geom = '<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 15000"/></a:avLst></a:prstGeom>'; // 3 pt on a 20 pt bar
  const x = xml(fill([shape(2, 'b:g:up:a', [0, 0, 20, 100], '', '1F5BE0', geom), shape(3, 'b:g:up:b', [30, 0, 20, 100], '', '1F5BE0', geom)], { values: { a: 100, b: 10 } }).file);
  assert.deepEqual([...x.matchAll(/fmla="val (\d+)"/g)].map((m) => +m[1]), [15000, 30000]);
});
test('the preview shows the page number and the letter spacing', () => {
  const body = '<p:txBody><a:bodyPr/><a:p><a:fld id="{1}" type="slidenum"><a:rPr sz="1200" spc="150"/><a:t>2</a:t></a:fld><a:r><a:rPr sz="1200"/><a:t> / 10</a:t></a:r></a:p></p:txBody>';
  const runs = slidesOf(deck(shape(2, 'Text 1', [0, 0, 50, 16], body)))[0].shapes[0].text!.runs; assert.deepEqual(runs.map((r) => r.text), ['2', ' / 10']); assert.deepEqual(runs.map((r) => r.spacing), [1.5, 0]);
});
test('long names on one line stay in their place', () => {
  const site = 'Ras Laffan Industrial City North Field Expansion Workshop'; const d = { text: { 'winners.1.sub': `T-967 · ${site}`, 'winners.2.sub': 'T-1 · Site A' }, values: {}, donuts: {}, notes: {} };
  const master = new Uint8Array(readFileSync('public/report/monthly-master.pptx')), all = slidesOf(fillPptx(master, d).file), words = JSON.stringify(all);
  const line = words.match(/T-967[^"]*/)![0];
  assert.ok(line.endsWith('…') && textWidth(line, 12, false) <= 200, line); assert.ok(words.includes('T-1 · Site A'));
});
test('line breaks and invisible characters in own words cannot damage the file or overflow the card', () => {
  const vt = String.fromCharCode(11), nul = String.fromCharCode(0), master = new Uint8Array(readFileSync('public/report/monthly-master.pptx'));
  const file = fillPptx(master, { text: { 'lesson1.p1.text': `one${vt}two${nul}\nthree\r\n\nfour`, footer: ['A\tB', ' C'] }, values: {}, donuts: {}, notes: { 1: `note${vt}one` } }).file;
  const words = JSON.stringify(slidesOf(file)); assert.ok(words.includes('one two three four'), 'words on one line'); assert.ok(words.includes('A B'));
  const z = unzipSync(file); for (const [k, v] of Object.entries(z)) if (k.endsWith('.xml')) assert.ok(!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(strFromU8(v)), k);
});
