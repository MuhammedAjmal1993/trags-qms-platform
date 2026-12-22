import test from 'node:test';
import assert from 'node:assert/strict';
import { strFromU8, strToU8 } from 'fflate';
import { fillParts, type FillDef } from '../../src/lib/formfill';

const X = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const SHEET = 'xl/worksheets/sheet1.xml';
const styles = `<styleSheet ${X}><numFmts count="1"><numFmt numFmtId="164" formatCode="dd\\-mmm\\-yyyy"/></numFmts><cellXfs count="5"><xf numFmtId="0"/><xf numFmtId="164"/><xf numFmtId="0"><alignment horizontal="left" wrapText="1"/></xf><xf numFmtId="49"/><xf numFmtId="0" applyAlignment="1"><alignment horizontal="center"/></xf></cellXfs></styleSheet>`;
const strings = `<sst ${X}><si><t>NCR No:</t></si><si><r><rPr><b/><sz val="10"/></rPr><t>Name</t></r><r><rPr><b/><sz val="10"/></rPr><t xml:space="preserve">: </t></r></si><si><t>Line ______ and ______ end</t></si><si><t>¨</t></si></sst>`;
const book = `<workbook ${X}><sheets><sheet name="A" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="1"/></workbook>`;
const sheet = `<worksheet ${X}><sheetFormatPr defaultRowHeight="15"/><cols><col min="1" max="3" width="10" customWidth="1"/></cols><sheetData><row r="3" ht="15"><c r="A3" s="2" t="s"><v>0</v></c><c r="C3" s="2"/><c r="E3" s="1"/></row><row r="5"><c r="A5" s="4" t="s"><v>1</v></c><c r="B5" s="4" t="s"><v>2</v></c><c r="D5" t="s"><v>3</v></c><c r="F5"><f>C3+1</f><v>1</v></c></row></sheetData><mergeCells count="1"><mergeCell ref="C3:D3"/></mergeCells></worksheet>`;
const xl = (over: Record<string, string> = {}) => Object.fromEntries(Object.entries({ 'xl/workbook.xml': book, 'xl/styles.xml': styles, 'xl/sharedStrings.xml': strings, [SHEET]: sheet, 'docProps/core.xml': '<x/>', ...over }).map(([k, v]) => [k, strToU8(v)]));
const def = (map: FillDef['map'], types: Record<string, string> = {}): FillDef => ({ kind: 'Excel', map, fields: Object.keys(map).map((key) => ({ key, label: key, type: types[key] ?? 'text' })) });
const run = (parts: Record<string, Uint8Array>, d: FillDef, v: Record<string, any>) => { const r = fillParts(parts, d, v); return { ...r, get: (p: string) => strFromU8(r.parts[p]) }; };

test('a value goes into its own cell and keeps the style of the cell', () => {
  const r = run(xl(), def({ no: [['v', SHEET, 'C3']] }), { no: 'NCR-1 & <2>' });
  assert.match(r.get(SHEET), /<c r="C3" s="2" t="inlineStr"><is><t xml:space="preserve">NCR-1 &amp; &lt;2&gt;<\/t><\/is><\/c><c r="E3" s="1"\/>/);
});
test('nothing else in the file changes', () => {
  const p = xl(), r = run(p, def({ no: [['v', SHEET, 'C3']] }), { no: 'A' });
  for (const k of Object.keys(p)) if (k !== SHEET && k !== 'xl/workbook.xml') assert.deepEqual(r.parts[k], p[k], k);
  assert.equal(r.get(SHEET).replace(/<c r="C3".*?<\/c>/, '<c r="C3" s="2"/>'), sheet);
});
test('an empty form comes back exactly as the blank format', () => {
  const p = xl(), r = run(p, def({ no: [['v', SHEET, 'C3']] }), { no: '', other: 'x' });
  for (const k of Object.keys(p)) assert.deepEqual(r.parts[k], p[k], k);
});
test('a date is an Excel date where the cell has a date format, otherwise a text', () => {
  const r = run(xl({ [SHEET]: sheet.replace('</cols>', '<col min="5" max="5" width="13"/></cols>') }), def({ a: [['v', SHEET, 'E3']], b: [['v', SHEET, 'C3']] }, { a: 'date', b: 'date' }), { a: '2026-12-22', b: '2026-12-22' });
  assert.match(r.get(SHEET), /<c r="E3" s="1"><v>46378<\/v><\/c>/);
  assert.match(r.get(SHEET), /22-Dec-2026/);
});
test('a plain number stays a number; codes with a leading zero and text cells stay text', () => {
  const r = run(xl(), def({ a: [['v', SHEET, 'C3']], b: [['v', SHEET, 'E9']] }), { a: '0012', b: '4021501' });
  assert.match(r.get(SHEET), /<t xml:space="preserve">0012<\/t>/);
  assert.match(r.get(SHEET), /<row r="9"><c r="E9"><v>4021501<\/v><\/c><\/row><\/sheetData>/);
});
test('a missing cell is added in the right order', () => {
  const r = run(xl(), def({ a: [['v', SHEET, 'B3']], b: [['v', SHEET, 'A4']] }), { a: 'x', b: 'y' });
  assert.match(r.get(SHEET), /r="A3".*r="B3".*r="C3".*<row r="4"><c r="A4".*<row r="5"/s);
});
test('a value after its label keeps the label and its letters', () => {
  const r = run(xl(), def({ n: [['l', SHEET, 'A5']] }), { n: 'Rao' });
  assert.match(r.get(SHEET), /<c r="A5" s="4" t="inlineStr"><is><r><rPr><b\/><sz val="10"\/><\/rPr><t>Name<\/t><\/r><r><rPr><b\/><sz val="10"\/><\/rPr><t xml:space="preserve">: <\/t><\/r><r><rPr><sz val="10"\/><\/rPr><t xml:space="preserve">Rao<\/t><\/r><\/is><\/c>/);
});
test('underscore lines are filled one by one', () => {
  const r = run(xl(), def({ a: [['u', SHEET, 'B5', 0]], b: [['u', SHEET, 'B5', 1]] }), { b: 'two' });
  assert.match(r.get(SHEET), /Line ______ and two end/);
});
test('boxes printed with the Wingdings font are ticked', () => {
  assert.match(run(xl(), def({ a: [['w', SHEET, 'D5']] }, { a: 'check' }), { a: true }).get(SHEET), /<c r="D5" t="inlineStr"><is><t xml:space="preserve">þ<\/t>/);
});
test('an own tick cell gets a tick mark; formulas are never overwritten and are calculated again', () => {
  const r = run(xl(), def({ a: [['t', SHEET, 'C3']], f: [['v', SHEET, 'F5']] }, { a: 'check' }), { a: true, f: '9' });
  assert.match(r.get(SHEET), /✓/); assert.match(r.get(SHEET), /<f>C3\+1<\/f>/);
  assert.match(r.get('xl/workbook.xml'), /<calcPr calcId="1" fullCalcOnLoad="1"\/>/);
  assert.deepEqual(r.notPlaced, ['f']);
});
test('a form control is ticked in both places Excel reads', () => {
  const ctl = 'xl/ctrlProps/ctrlProp1.xml', vml = 'xl/drawings/vmlDrawing1.vml';
  const p = xl({ [ctl]: '<formControlPr objectType="CheckBox" noThreeD="1"/>', [vml]: '<xml><v:shape id="_x0000_s10" type="t"><x:ClientData ObjectType="Checkbox"><x:Anchor>1</x:Anchor><x:NoThreeD/></x:ClientData></v:shape><v:shape id="_x0000_s11" type="t"><x:ClientData ObjectType="Checkbox"><x:Anchor>2</x:Anchor><x:Checked>1</x:Checked></x:ClientData></v:shape></xml>' });
  const d = def({ a: [['c', ctl, vml, '_x0000_s10']] }, { a: 'check' });
  const r = run(p, d, { a: true });
  assert.match(r.get(ctl), /objectType="CheckBox" checked="Checked"/);
  assert.match(r.get(vml), /_x0000_s10"[^]*?<x:Anchor>1<\/x:Anchor><x:Checked>1<\/x:Checked>[^]*?_x0000_s11"/);
  const off = run(r.parts, d, { a: false });
  assert.doesNotMatch(off.get(ctl), /checked=/); assert.equal(off.get(vml).match(/<x:Checked>/g)!.length, 1);
});
test('a drawn square gets a black tick inside', () => {
  const dr = 'xl/drawings/drawing1.xml';
  const p = xl({ [dr]: '<xdr:wsDr><xdr:sp><xdr:nvSpPr><xdr:cNvPr id="7" name="R"/></xdr:nvSpPr><xdr:spPr/><xdr:style/><xdr:txBody><a:bodyPr anchor="t"/><a:p/></xdr:txBody></xdr:sp><xdr:sp><xdr:nvSpPr><xdr:cNvPr id="8" name="R"/></xdr:nvSpPr><xdr:spPr/></xdr:sp></xdr:wsDr>' });
  const x = run(p, def({ a: [['s', dr, '7']], b: [['s', dr, '8']] }, { a: 'check', b: 'check' }), { a: true, b: true }).get(dr);
  assert.equal(x.match(/✓/g)!.length, 2); assert.match(x, /<xdr:style\/><xdr:txBody>/); assert.match(x, /<xdr:spPr\/><xdr:txBody>/); assert.match(x, /srgbClr val="000000"/);
});
test('a long text makes its row taller and says so', () => {
  const r = run(xl(), def({ a: [['v', SHEET, 'C3']] }, { a: 'textarea' }), { a: 'word '.repeat(60) });
  const ht = Number(r.get(SHEET).match(/<row r="3" ht="([\d.]+)"/)![1]);
  assert.ok(ht > 60, String(ht)); assert.match(r.get(SHEET), /<row r="3"[^>]*customHeight="1"/); assert.deepEqual(r.grown, ['a']);
});
test('signature fields are never filled', () => {
  const p = xl(), r = run(p, def({ s: [['v', SHEET, 'C3']] }, { s: 'signature' }), { s: 'Rao' });
  assert.deepEqual(r.parts[SHEET], p[SHEET]);
});

// ---------------- Word
const DOC = 'word/document.xml';
const para = (t: string, pr = '') => `<w:p w14:paraId="1">${pr}<w:r><w:rPr><w:b/><w:sz w:val="18"/></w:rPr><w:t>${t}</w:t></w:r></w:p>`;
const wdoc = `<w:document><w:body>${para('Remarks:')}<w:tbl><w:tr><w:tc><w:tcPr/>${para('Client')}</w:tc><w:tc><w:tcPr/><w:p><w:pPr><w:jc w:val="center"/><w:rPr><w:sz w:val="16"/></w:rPr></w:pPr></w:p></w:tc><w:tc><w:p w:rsidR="1"/></w:tc></w:tr></w:tbl><w:p><w:r><w:t>To:</w:t></w:r><w:r><w:tab/><w:tab/><w:t>Date:</w:t></w:r></w:p><w:p><w:r><w:t>Emp ____</w:t></w:r><w:r><w:t>____ end</w:t></w:r></w:p></w:body></w:document>`;
const word = (map: FillDef['map'], v: Record<string, any>, types: Record<string, string> = {}, doc = wdoc) => run({ [DOC]: strToU8(doc) }, { ...def(map, types), kind: 'Word' }, v).get(DOC);

test('Word: an empty table cell takes the value with the letters set for that cell', () => {
  assert.match(word({ a: [['v', DOC, 1]] }, { a: 'QE & Co' }), /<w:jc w:val="center"\/><w:rPr><w:sz w:val="16"\/><\/w:rPr><\/w:pPr><w:r><w:rPr><w:sz w:val="16"\/><\/w:rPr><w:t xml:space="preserve">QE &amp; Co<\/w:t><\/w:r><\/w:p>/);
  assert.match(word({ a: [['v', DOC, 2]] }, { a: 'x' }), /<w:p w:rsidR="1"><w:r><w:t xml:space="preserve">x<\/w:t><\/w:r><\/w:p>/);
});
test('Word: a value after a label is not bold, and lines are kept', () => {
  assert.match(word({ a: [['p', DOC, 0]] }, { a: 'one\ntwo' }), /Remarks:<\/w:t><\/w:r><w:r><w:rPr><w:sz w:val="18"\/><\/w:rPr><w:t xml:space="preserve"> one<\/w:t><w:br\/><w:t xml:space="preserve">two<\/w:t><\/w:r><\/w:p>/);
});
test('Word: labels on one line get their own value', () => {
  const x = word({ to: [['n', DOC, 4, 0]], d: [['n', DOC, 4, 1]] }, { to: 'All', d: '2026-12-22' }, { d: 'date' });
  assert.match(x, /To:<\/w:t><\/w:r><w:r><w:t xml:space="preserve"> All<\/w:t><\/w:r><w:r><w:tab\/><w:tab\/><w:t>Date:<\/w:t><\/w:r><w:r><w:t xml:space="preserve"> 22-Dec-2026/);
});
test('Word: a line of underscores that is split in the file is filled once', () => {
  const x = word({ a: [['q', DOC, 5, 0]] }, { a: '1009' });
  assert.match(x, /Emp 1009<\/w:t>/); assert.match(x, /<w:t[^>]*> end<\/w:t>/);
});
test('Word: symbols, check fields, check boxes, printed boxes and drawn squares are ticked', () => {
  const d = '<w:document><w:p><w:r><w:sym w:font="Wingdings" w:char="F071"/></w:r><w:r><w:fldChar><w:ffData><w:checkBox><w:sizeAuto/><w:default w:val="0"/></w:checkBox></w:ffData></w:fldChar></w:r><w:sdt><w:sdtPr><w14:checkbox><w14:checked w14:val="0"/></w14:checkbox></w:sdtPr><w:sdtContent><w:r><w:t>☐</w:t></w:r></w:sdtContent></w:sdt><w:r><w:t>☐ Yes ☐ No</w:t></w:r><wps:wsp><wps:spPr/><wps:style/><wps:bodyPr lIns="9"/></wps:wsp></w:p></w:document>';
  const x = word({ a: [['g', DOC, 'sym', 0]], b: [['g', DOC, 'fld', 0]], c: [['g', DOC, 'w14', 0]], d: [['g', DOC, 'chr', 1, 1]], e: [['g', DOC, 'wsp', 0]] }, { a: true, b: true, c: true, d: true, e: true }, { a: 'check', b: 'check', c: 'check', d: 'check', e: 'check' }, d);
  assert.match(x, /w:char="F0FE"/); assert.match(x, /<w:default w:val="0"\/><w:checked\/><\/w:checkBox>/);
  assert.match(x, /<w14:checked w14:val="1"\/>/); assert.match(x, /<w:sdtContent><w:r><w:t>☒<\/w:t>/); assert.match(x, /☐ Yes ☒ No/);
  assert.match(x, /<wps:style\/><wps:txbx><w:txbxContent>[^]*✓[^]*<\/w:txbxContent><\/wps:txbx><wps:bodyPr/);
});
test('characters that would make the file unreadable are removed', () => {
  assert.match(word({ a: [['v', DOC, 1]] }, { a: 'a\u0000b\u000bc\ud800d' }), />abcd</);
});
test('Word: a dotted line is filled like a line of underscores', () => {
  const d = '<w:document><w:p><w:r><w:t>Emp No :……………….</w:t></w:r></w:p></w:document>';
  assert.match(word({ a: [['q', DOC, 0, 0]] }, { a: '1009' }, {}, d), /Emp No :1009<\/w:t>/);
});
test('Word: a round choice is selected, and a choice that is already selected in the blank can be cleared', () => {
  const d = '<w:document><w:p><w:r><w:t>◉ APPROVED ○ REJECTED</w:t></w:r></w:p></w:document>';
  assert.match(word({ a: [['g', DOC, 'chr', 0, 0]], b: [['g', DOC, 'chr', 0, 1]] }, { a: false, b: true }, { a: 'check', b: 'check' }, d), /○ APPROVED ◉ REJECTED/);
});
test('empty letter runs of a label are left out: Excel refuses them in a filled cell', () => {
  const p = xl({ 'xl/sharedStrings.xml': `<sst ${X}><si><t>x</t></si><si><r><t>Comments:</t></r><r><rPr><sz val="10"/></rPr><t/></r></si></sst>` });
  assert.doesNotMatch(run(p, def({ n: [['l', SHEET, 'A5']] }), { n: 'ok' }).get(SHEET), /<t\/>|<t><\/t>/);
});
test('Word: an indent as wide as the cell is left out, so the entry can be read; a fitting one stays', () => {
  const cell = (w: number, ind: string) => `<w:document><w:body><w:tbl><w:tr><w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/></w:tcPr><w:p><w:pPr><w:spacing w:line="480"/><w:ind ${ind}/></w:pPr></w:p></w:tc></w:tr></w:tbl></w:body></w:document>`;
  const go = (w: number, ind: string, t = '12') => word({ c: [['v', DOC, 0]] }, { c: t }, {}, cell(w, ind));
  assert.match(go(751, 'w:left="720"'), /w:line="480"\/><w:ind w:left="0"\/>[\s\S]*12</);
  assert.match(go(751, 'w:left="720" w:hanging="720"'), /w:left="720" w:hanging="720"/);
  assert.match(go(3000, 'w:left="720"'), /w:left="720"/);
  assert.doesNotMatch(go(4051, 'w:left="99" w:right="4811"', 'Fabrication shop'), /4811/);
  assert.doesNotMatch(go(3363, 'w:left="-450" w:right="-567"'), /-450/);
  assert.match(go(3363, 'w:left="-90"'), /-90/);
});
const roomy = (over: Partial<FillDef>, map: FillDef['map'], v: Record<string, any>, types: Record<string, string> = {}, extra: Record<string, string> = {}) => run(xl(extra), { ...def(map, types), ...over }, v);
const LONG = 'A remark that needs far more room than this narrow cell has';
test('a longer text in a narrow cell joins the free cells to its right; a short one does not', () => {
  const wide = { [SHEET]: { C3: 'D3' } }, free = { [SHEET]: sheet.replace(/<mergeCells[\s\S]*<\/mergeCells>/, '<mergeCells count="1"><mergeCell ref="A20:B20"/></mergeCells>') };
  const r = roomy({ wide }, { n: [['v', SHEET, 'C3']] }, { n: LONG }, {}, free);
  assert.match(r.get(SHEET), /<\/sheetData>[\s\S]*<mergeCells count="2"><mergeCell ref="A20:B20"\/><mergeCell ref="C3:D3"\/><\/mergeCells>/);
  assert.doesNotMatch(roomy({ wide }, { n: [['v', SHEET, 'C3']] }, { n: 'ok' }, {}, free).get(SHEET), /C3:D3/);
});
test('the list of joined cells is made in its right place when the sheet has none', () => {
  const s = `<worksheet ${X}><cols><col min="1" max="4" width="4"/></cols><sheetData><row r="1"><c r="A1" s="2"/></row></sheetData><autoFilter ref="A1:B1"/><conditionalFormatting sqref="A1"/><pageMargins left="1"/></worksheet>`;
  assert.match(roomy({ wide: { [SHEET]: { A1: 'D1' } } }, { n: [['v', SHEET, 'A1']] }, { n: LONG }, {}, { [SHEET]: s }).get(SHEET), /<autoFilter ref="A1:B1"\/><mergeCells count="1"><mergeCell ref="A1:D1"\/><\/mergeCells><conditionalFormatting/);
});
test('a date in a column that is too narrow for it is written as text, not shown as ####', () => {
  const s = sheet.replace('min="1" max="3" width="10"', 'min="1" max="9" width="5"');
  assert.match(roomy({}, { d: [['v', SHEET, 'E3']] }, { d: '2026-12-22' }, { d: 'date' }, { [SHEET]: s }).get(SHEET), /<c r="E3" s="1" t="inlineStr"><is><t xml:space="preserve">22-Dec-2026</);
});
test('a date after a label at the page edge is written smaller, so it is not cut', () => {
  const r = roomy({ fit: { [SHEET]: { D9: 12 } } }, { d: [['l', SHEET, 'D9']] }, { d: '2026-12-22' }, { d: 'date' }, { [SHEET]: sheet.replace('</sheetData>', '<row r="9"><c r="D9" t="s"><v>0</v></c></row></sheetData>') });
  assert.match(r.get(SHEET), /<is><r><t xml:space="preserve">NCR No:<\/t><\/r><r><rPr><sz val="\d(\.\d)?"\/>[\s\S]*22-Dec-2026/);
});
test('entries that may be cut in the file are named', () => {
  const one = `<worksheet ${X}><cols><col min="1" max="4" width="6"/></cols><sheetData><row r="1"><c r="A1"/><c r="B1"><v>1</v></c></row><row r="2"><c r="A2"/></row></sheetData></worksheet>`;
  const go = (c: string) => roomy({}, { n: [['v', SHEET, c]] }, { n: LONG }, {}, { [SHEET]: one }).cut;
  assert.deepEqual(go('A1'), ['n']); assert.deepEqual(go('A2'), []);
});

// The number formats of the real blanks: what Excel shows must be what was typed.
const FMT = ['General', '0', '0%', '0.00%', '0.0', '#,##0', '0.00;-0.00;;@', '# ?/?'];
const numStyles = `<styleSheet ${X}><numFmts count="3"><numFmt numFmtId="164" formatCode="0.0"/><numFmt numFmtId="165" formatCode="0.00;-0.00;;@"/><numFmt numFmtId="170" formatCode="# ?/?"/></numFmts><cellXfs count="8">${[0, 1, 9, 10, 164, 3, 165, 170].map((n) => `<xf numFmtId="${n}" fontId="0" borderId="2" xfId="0"/>`).join('')}</cellXfs></styleSheet>`;
const typed = (format: string, v: string) => {
  const s = `<worksheet ${X}><cols><col min="1" max="4" width="20"/></cols><sheetData><row r="1"><c r="A1" s="${FMT.indexOf(format)}"/></row></sheetData></worksheet>`;
  const r = run(xl({ [SHEET]: s, 'xl/styles.xml': numStyles }), def({ n: [['v', SHEET, 'A1']] }), { n: v }), st = r.get('xl/styles.xml');
  const c = r.get(SHEET).match(/<c r="A1" s="(\d+)"[^>]*>(.*?)<\/c>/)!, xfs = st.match(/<cellXfs[\s\S]*<\/cellXfs>/)![0].match(/<xf\b[^>]*>/g)!, xf = xfs[+c[1]], id = xf.match(/numFmtId="(\d+)"/)![1];
  assert.equal(Number(st.match(/<cellXfs count="(\d+)"/)![1]), xfs.length); assert.equal(Number(st.match(/<numFmts count="(\d+)"/)![1]), st.match(/<numFmt\b/g)!.length);
  assert.match(xf, /borderId="2"/, 'the cell keeps its border and letters');
  return { v: c[2].replace(/<\/?v>/g, ''), format: st.match(new RegExp(`numFmtId="${id}" formatCode="([^"]*)"`))?.[1] ?? id, same: st === numStyles };
};
test('a percentage is typed as a person reads it: 65 stays 65%', () => {
  assert.deepEqual(typed('0%', '65'), { v: '0.65', format: '9', same: true });
  assert.deepEqual(typed('0.00%', '2.5'), { v: '0.025', format: '10', same: true });
  assert.deepEqual(typed('0%', '2.5'), { v: '0.025', format: '0.0%', same: false });
});
test('decimals are never rounded away by the format of the cell', () => {
  assert.deepEqual(typed('0', '12'), { v: '12', format: '1', same: true });
  assert.deepEqual(typed('0', '12.5'), { v: '12.5', format: '0.0', same: false });
  assert.deepEqual(typed('#,##0', '1234.75'), { v: '1234.75', format: '2', same: false });
  assert.deepEqual(typed('0.0', '8.25'), { v: '8.25', format: '2', same: false });
});
test('clause 8.10 does not become 8.1, and a long number is not shown as 1.2E+11', () => {
  assert.deepEqual(typed('General', '8.10'), { v: '8.10', format: '2', same: false });
  assert.deepEqual(typed('General', '8.1'), { v: '8.1', format: '0', same: true });
  assert.deepEqual(typed('General', '123456789012'), { v: '123456789012', format: '1', same: false });
});
test('a zero is shown also where the format hides it; fractions show the typed number', () => {
  assert.deepEqual(typed('0.00;-0.00;;@', '0'), { v: '0', format: '1', same: false });
  assert.deepEqual(typed('0.00;-0.00;;@', '-3.5'), { v: '-3.5', format: '165'.replace('165', '0.00;-0.00;;@'), same: true });
  assert.deepEqual(typed('# ?/?', '1.3'), { v: '1.3', format: '0.0', same: false });
});
test('in a narrow cell Excel cannot round a number: it is a text, or keeps its decimals where the sheet calculates', () => {
  const go = (v: string, more = '', view = '', st = 0, w = 4) => { const s = `<worksheet ${X}>${view}<cols><col min="1" max="4" width="${w}"/></cols><sheetData><row r="1"><c r="A1" s="${st}"/>${more}</row></sheetData></worksheet>`; const r = run(xl({ [SHEET]: s, 'xl/styles.xml': numStyles }), def({ n: [['v', SHEET, 'A1']] }), { n: v }); return { c: r.get(SHEET).match(/<c r="A1".*?<\/c>/)![0], st: r.get('xl/styles.xml'), cut: r.cut }; };
  assert.match(go('12.5').c, /t="inlineStr".*>12\.5</); assert.match(go('2.5', '', '', 2).c, /t="inlineStr".*>2\.5%</);
  const f = go('12.5', '<c r="B1"><f>A1*2</f></c>'); assert.match(f.c, /<v>12\.5<\/v>/); assert.doesNotMatch(f.c, /s="0"/); assert.match(f.st, /formatCode="0\.0"/); assert.deepEqual(f.cut, ['n']);
  assert.match(go('12.5', '', '', 0, 12).c, /<c r="A1" s="0"><v>12\.5</);
  assert.match(go('0', '', '<sheetViews><sheetView showZeros="0" workbookViewId="0"/></sheetViews>', 0, 12).c, /t="inlineStr".*>0</);
  assert.match(go('1234567', '', '', 5, 9).c, /t="inlineStr".*>1234567</, 'the format adds two commas');
});
test('in a cell printed sideways the row height counts, not the column width', () => {
  const go = (ht: number) => run(xl({ [SHEET]: `<worksheet ${X}><cols><col min="1" max="1" width="30"/></cols><sheetData><row r="1" ht="${ht}"><c r="A1" s="0"/></row></sheetData></worksheet>`, 'xl/styles.xml': numStyles.replace('<xf numFmtId="0" fontId="0" borderId="2" xfId="0"/>', '<xf numFmtId="0" fontId="0" borderId="2" xfId="0"><alignment textRotation="90"/></xf>') }), def({ n: [['v', SHEET, 'A1']] }), { n: '1234.56' }).get(SHEET);
  assert.match(go(20), /t="inlineStr"/); assert.match(go(120), /<v>1234\.56</);
});
test('a number that is wider than its cell is named', () => {
  const s = `<worksheet ${X}><cols><col min="1" max="4" width="3"/></cols><sheetData><row r="1"><c r="A1"/></row></sheetData></worksheet>`;
  assert.deepEqual(roomy({}, { n: [['v', SHEET, 'A1']] }, { n: '1234567' }, {}, { [SHEET]: s }).cut, ['n']);
});
