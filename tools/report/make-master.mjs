// Makes the default master of the Monthly QA/QC Report from the November 2026 file: gives each shape its field name,
// draws every bar at full size, and replaces all names and figures by sample words.
// Usage: node tools/report/make-master.mjs "<November 2026.pptx>" public/report/monthly-master.pptx
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

const [src, out] = process.argv.slice(2);
const PT = 12700, z = unzipSync(new Uint8Array(readFileSync(src)));
const SHAPE = /<p:(sp|pic)>[\s\S]*?<\/p:\1>/g, BOX = /<a:off x="(-?\d+)" y="(-?\d+)"\/>\s*<a:ext cx="(\d+)" cy="(\d+)"\/>/;
const box = (s) => s.match(BOX).slice(1).map((v) => Number(v) / PT);
const place = (s, [x, y, w, h]) => s.replace(BOX, `<a:off x="${Math.round(x * PT)}" y="${Math.round(y * PT)}"/><a:ext cx="${Math.round(w * PT)}" cy="${Math.round(h * PT)}"/>`);
const rename = (s, n) => s.replace(/(<p:cNvPr id="\d+" name=")[^"]*"/, `$1${n}"`);
const text = (s, ...runs) => { let i = 0; return s.replace(/<a:t>[^<]*<\/a:t>/g, () => `<a:t>${runs[i++] ?? ''}</a:t>`); };
/** Corners of 3 pt, whatever the size of the bar. */
const corners = (s) => { const b = box(s); return s.replace(/(name="adj" fmla="val )\d+/, `$1${Math.min(50000, Math.round(300000 / Math.min(b[2], b[3])))}`); };
const color = (s, c) => s.replace(/(<\/a:(?:prst|cust)Geom><a:solidFill><a:srgbClr val=")\w{6}/, `$1${c}`);

class Slide {
  constructor(n) { this.n = n; this.path = `ppt/slides/slide${n}.xml`; this.xml = strFromU8(z[this.path]); this.shapes = [...this.xml.matchAll(SHAPE)].map((m) => m[0]); this.names = this.shapes.map((s) => s.match(/name="([^"]*)"/)[1]); this.next = 900; }
  at(name) { const i = this.names.indexOf(name); if (i < 0 || this.shapes[i] === null) throw new Error(`Slide ${this.n}: no shape "${name}"`); return i; }
  get(name) { return this.shapes[this.at(name)]; }
  /** Text shape number k becomes field f, with sample words. */
  t(k, f, ...sample) { const i = this.at(`Text ${k}`); this.shapes[i] = text(rename(this.shapes[i], `t:${f}`), ...(sample.length ? sample : ['Sample'])); return this; }
  name(shape, n) { const i = this.at(shape); this.shapes[i] = rename(this.shapes[i], n); return this; }
  edit(shape, f) { const i = this.at(shape); this.shapes[i] = f(this.shapes[i]); return this; }
  drop(shape) { this.shapes[this.at(shape)] = null; return this; }
  add(s, after) { const id = this.next++; s = s.replace(/<p:cNvPr id="\d+"/, `<p:cNvPr id="${id}"`); this.shapes.push(s); this.names.push(`new ${id}`); return this; }
  /** A bar with its value label: the bar goes to full size and the label keeps its distance. */
  bar(shape, label, group, dir, f, full, field = `${f}.n`) {
    const b = box(this.get(shape)), l = box(this.get(`Text ${label}`)), base = b[1] + b[3];
    this.edit(shape, (s) => corners(place(rename(s, `b:${group}:${dir}:${f}`), dir === 'up' ? [b[0], base - full, b[2], full] : [b[0], b[1], full, b[3]])));
    this.t(label, `${field} @${f}`, '0');
    this.edit(`Text ${label}`, (s) => dir === 'up' ? place(s, [b[0] - 12, base - full - 2 - l[3], b[2] + 24, l[3]]).replace(/algn="l"/, 'algn="ctr"') : place(s, [b[0] + full + 8, l[1], 60, l[3]]));
    return this;
  }
  /** A stacked bar of equal parts, all of them present; the label follows its end. */
  stack(old, label, group, key, parts, x, full, like) {
    const y = box(this.get(old[0]))[1], tpl = this.get(like), w = full / parts.length;
    this.pending ??= []; this.pending.push(...parts.map(([p, c], i) => color(place(rename(tpl, `s:${group}:right:${key}:${key}.${p}`), [x + i * w, y, w, 16]), c)));
    const l = box(this.get(`Text ${label}`)); this.t(label, `${key}.n @${key}`, '0'); this.edit(`Text ${label}`, (s) => place(s, [x + full + 8, l[1], 80, l[3]]));
    this.old = [...(this.old ?? []), ...old]; return this;
  }
  save() {
    for (const o of this.old ?? []) this.drop(o); for (const p of this.pending ?? []) this.add(p);
    let i = 0; const kept = this.shapes.length, first = [...this.xml.matchAll(SHAPE)].length;
    let xml = this.xml.replace(SHAPE, () => this.shapes[i++] ?? '');
    if (kept > first) xml = xml.replace('</p:spTree>', `${this.shapes.slice(first).filter(Boolean).join('')}</p:spTree>`);
    z[this.path] = strToU8(xml);
  }
}
const RED = '8E1F1F', BLUE = '3A7BFF', SAND = 'F5B963', TEAL = '0F8A7E', GREY = 'C9D1DE';
const footer = ['Department', ' · Monthly QA/QC Report · Month'];
const list = (n, f) => Array.from({ length: n }, (_, i) => f(i + 1, i));

new Slide(1).t(3, 'month', 'Month 2026').t(10, 'cutoff', '01 Jan 2026').save();

const s2 = new Slide(2).t(1, 'title.summary', 'Month at a Glance').t(3, 'badge.summary').t(79, 'footer', ...footer);
[[6, 'kpi.audits', 8], [11, 'kpi.findings', 13], [16, 'kpi.people', 18], [21, 'kpi.weld', 23], [26, 'kpi.awards', 28]].forEach(([v, f, s]) => s2.t(v, f, '0').t(s, `${f}.sub`));
s2.t(31, 'trend.change', '0%'); list(6, (k, i) => s2.bar(`Shape ${34 + i * 2}`, 33 + i * 2, 'trend', 'up', `trend.${k}`, 115).t(45 + i, `trend.${k}.month`, 'Mon'));
s2.t(52, 'title.execution', 'Execution vs Plan');
['surveillance', 'audit', 'qwa', 'training'].forEach((k, i) => ['planned', 'conducted'].forEach((p, j) => s2.bar(`Shape ${56 + i * 4 + j * 2}`, 55 + i * 4 + j * 2, 'exec', 'up', `exec.${k}.${p}`, 100)));
s2.save();

const s3 = new Slide(3).t(25, 'month.short', 'Mon').t(52, 'title.outcomes', 'Key Outcomes').t(65, 'footer', ...footer).t(45, 'auditmix.total', '0').name('Image 0', 'd:auditmix');
[[5, 'audits.planned', 7], [10, 'audits.conducted', 12], [15, 'audits.completion', 17], [20, 'audits.findings', 22]].forEach(([v, f, s]) => s3.t(v, f, '0').t(s, `${f}.sub`));
[['surveillance', 27, 29], ['audit', 31, 33], ['qwa', 35, 37]].forEach(([k, b, l]) => { ['planned', 'conducted'].forEach((p, j) => s3.edit(`Shape ${b + j}`, (s) => { const q = box(s); return corners(place(rename(s, `b:plan:right:plan.${k}.${p}`), [q[0], q[1], 95, q[3]])); })); s3.t(l, `plan.${k}`, '0 / 0'); });
s3.name('Shape 47', 'x:auditmix.1').t(48, 'auditmix.1').name('Shape 49', 'x:auditmix.2').t(50, 'auditmix.2');
{ const m = s3.get('Shape 49'), t = s3.get('Text 50'), a = box(m), b = box(t); s3.edit('Text 50', (s) => place(s, [b[0], b[1], 140, b[3]])); s3.add(color(place(rename(m, 'x:auditmix.3'), [a[0], a[1] + 20.4, a[2], a[3]]), RED)).add(place(rename(t, 't:auditmix.3'), [b[0], b[1] + 20.4, 140, b[3]])); }
list(4, (k, i) => s3.name(`Shape ${[53, 56, 59, 62][i]}`, `x:outcomes.${k}`).t([54, 57, 60, 63][i], `outcomes.${k}`).t([55, 58, 61, 64][i], `outcomes.${k}.text`));
s3.save();

const s4 = new Slide(4).t(5, 'findings.total', '0').t(7, 'findings.total.sub').t(10, 'findings.audit', '0').t(11, 'findings.audit.label').t(12, 'findings.audit.sub').t(15, 'findings.operational', '0').t(16, 'findings.operational.label').t(17, 'findings.operational.sub')
  .t(20, 'findings.ncr', '0').t(22, 'findings.ncr.sub').t(25, 'findings.closure', '0%').t(27, 'findings.closure.sub').t(53, 'findings.high', '0 High Risk').t(87, 'criticality', 'Criticality:', ' sample').t(88, 'footer', ...footer);
[[['Shape 32', 'Shape 33'], 34], [['Shape 36'], 37], [['Shape 39'], 40], [['Shape 42', 'Shape 43'], 44]].forEach(([o, l], i) => s4.stack(o, l, 'sources', `src${i + 1}`, [['ncr', RED], ['obs', BLUE], ['afi', SAND]], 172, 99, 'Shape 36'));
list(5, (k, i) => s4.t([54, 57, 60, 63, 66][i], `functions.${k}`).bar(`Shape ${[55, 58, 61, 64, 67][i]}`, [56, 59, 62, 65, 68][i], 'functions', 'right', `functions.${k}`, 100));
[[['Shape 73'], 74], [['Shape 76', 'Shape 77'], 78], [['Shape 80', 'Shape 81'], 82]].forEach(([o, l], i) => s4.stack(o, l, 'closing', `close${i + 1}`, [['closed', TEAL], ['open', GREY]], 762.6, 84, 'Shape 36'));
s4.save();

const s5 = new Slide(5).t(1, 'title.training', 'Training Delivered').t(44, 'departments.badge').t(45, 'departments.total', '0').name('Image 0', 'd:departments').t(53, 'footer', ...footer);
[[5, 'training.held', 7], [10, 'training.people', 12], [15, 'training.delivered', 17], [20, 'training.functions', 22]].forEach(([v, f, s]) => s5.t(v, f, '0').t(s, `${f}.sub`));
list(4, (k, i) => s5.t(26 + i * 4, `sessions.${k}`).t(27 + i * 4, `sessions.${k}.sub`).bar(`Shape ${28 + i * 4}`, 29 + i * 4, 'sessions', 'right', `sessions.${k}`, 170));
list(3, (k, i) => s5.name(`Shape ${47 + i * 2}`, `x:departments.${k}`).t(48 + i * 2, `departments.${k}`).edit(`Text ${48 + i * 2}`, (s) => { const b = box(s); return place(s, [b[0], b[1], 205, b[3]]); }));
{ const m = s5.get('Shape 51'), t = s5.get('Text 52'), a = box(m), b = box(t); s5.add(color(place(rename(m, 'x:departments.4'), [a[0], a[1] + 20.4, a[2], a[3]]), '8A97AD')).add(place(rename(t, 't:departments.4'), [b[0], b[1] + 20.4, 205, b[3]])); }
s5.save();

const s6 = new Slide(6).t(2, 'subtitle.nfi').t(3, 'badge.rfi').t(7, 'nfi.raised.label').t(22, 'rfi.ytd.label').t(25, 'title.nfi').t(26, 'nfi.badge').t(39, 'nfi.footprint', 'Vendor footprint:', ' sample').t(42, 'rfi.period').t(58, 'footer', ...footer);
[[6, 'nfi.raised', 8], [11, 'nfi.inspections', 13], [16, 'nfi.closure', 18], [21, 'rfi.ytd', 23]].forEach(([v, f, s]) => s6.t(v, f, '0').t(s, `${f}.sub`));
[[['Shape 28', 'Shape 29'], 30], [['Shape 32', 'Shape 33'], 34]].forEach(([o, l], i) => s6.stack(o, l, 'nfi', `nfi${i + 1}`, [['done', TEAL], ['open', GREY]], 167, 195, 'Shape 44'));
list(5, (k, i) => s6.t(43 + i * 3, `disciplines.${k}`).bar(`Shape ${44 + i * 3}`, 45 + i * 3, 'disciplines', 'right', `disciplines.${k}`, 215));
s6.save();

const s7 = new Slide(7).t(3, 'badge.weld').t(74, 'weld.watch', 'Watch-points:', ' sample').t(75, 'footer', ...footer), badge = s7.get('Text 3');
[[6, 'weld.joints', 8], [11, 'weld.rt', 13], [16, 'weld.rejected', 18], [21, 'weld.films', 23], [26, 'weld.rate', 28], [31, 'weld.linear', 33]].forEach(([v, f, s]) => s7.t(v, f, '0').t(s, `${f}.sub`));
list(6, (k, i) => s7.t(37 + i * 3, `sites.${k}`).bar(`Shape ${38 + i * 3}`, 39 + i * 3, 'sites', 'right', `sites.${k}`, 190));
list(5, (k, i) => s7.bar(`Shape ${60 + i * 2}`, 59 + i * 2, 'rates', 'up', `rates.${k}`, 95).t(69 + i, `rates.${k}.name`));
s7.save();

const s8 = new Slide(8).t(6, 'feedback.month.label').t(35, 'title.highlights').t(36, 'highlights.badge').t(24, 'title.feedback').name('Image 0', 'd:feedback').t(26, 'feedback.total', '0').t(53, 'footer', ...footer);
[[5, 'feedback.month', 7], [10, 'feedback.positive', 12], [15, 'feedback.surveys', 17], [20, 'feedback.claims', 22]].forEach(([v, f, s]) => s8.t(v, f, '0').t(s, `${f}.sub`));
list(3, (k, i) => s8.name(`Shape ${28 + i * 2}`, `x:feedback.${k}`).t(29 + i * 2, `feedback.${k}`));
list(4, (k, i) => s8.name(`Shape ${37 + i * 4}`, `x:highlights.${k}`).t(38 + i * 4, `highlights.${k}`).t(39 + i * 4, `highlights.${k}.ref`).t(40 + i * 4, `highlights.${k}.text`));
s8.save();

const s9 = new Slide(9).t(6, 'awards.nominated.label').t(11, 'awards.selected.label').t(51, 'title.winners').t(52, 'winners.badge').t(68, 'awards.note').t(69, 'footer', ...footer);
[[5, 'awards.nominated', 7], [10, 'awards.selected', 12], [15, 'awards.year', 17], [20, 'awards.other', 22]].forEach(([v, f, s]) => s9.t(v, f, '0').t(s, `${f}.sub`));
[[26, ['Shape 27', 'Shape 28'], 29], [30, ['Shape 31'], 32], [33, ['Shape 34', 'Shape 35'], 36], [37, ['Shape 38'], 39], [40, ['Shape 41'], 42], [43, ['Shape 44'], 45]].forEach(([n, o, l], i) => s9.t(n, `aw${i + 1}`).stack(o, l, 'awards', `aw${i + 1}`, [['won', TEAL], ['rest', GREY]], 182, 144, 'Shape 31'));
list(5, (k, i) => s9.name(`Shape ${53 + i * 3}`, `x:winners.${k}`).t(54 + i * 3, `winners.${k}`).t(55 + i * 3, `winners.${k}.sub`));
list(5, (k, i) => s9.edit(`Text ${54 + i * 3}`, (s) => { const b = box(s); return place(s, [502, b[1], 190, b[3]]); }).edit(`Text ${55 + i * 3}`, (s) => { const b = box(s); return place(s, [696, b[1], 200, b[3]]).replace('algn="l"', 'algn="r"'); }));
s9.add(rename(badge, 't:badge.awards')).save();

const s10 = new Slide(10).t(2, 'subtitle.lessons').t(47, 'footer', ...footer);
[[5, 'lessons.k1'], [10, 'lessons.k2'], [15, 'lessons.k3'], [20, 'lessons.k4']].forEach(([v, f]) => s10.t(v, f, '0').t(v + 1, `${f}.label`).t(v + 2, `${f}.sub`));
[[24, 25, [[26, 27, 28], [29, 30, 31], [32, 33, 34]]], [36, 37, [[38, 39, 40], [41, 42, 43], [44, 45, 46]]]].forEach(([title, b, parts], c) => { const f = `lesson${c + 1}`; s10.t(title, f).t(b, `${f}.badge`);
  parts.forEach(([m, h, x], i) => s10.name(`Shape ${m}`, `x:${f}.p${i + 1}`).t(h, `${f}.p${i + 1}`).t(x, `${f}.p${i + 1}.text`)); });
// The first lesson gets the roomier spacing of the second.
[[26, 38], [29, 41], [32, 44]].forEach(([a, b]) => s10.edit(`Shape ${a}`, (s) => { const p = box(s), q = box(s10.get(`Shape ${b}`)); return place(s, [p[0], q[1], p[2], q[3]]); }));
[[27, 39], [28, 40], [30, 42], [31, 43], [33, 45], [34, 46]].forEach(([a, b]) => s10.edit(`Text ${a}`, (s) => { const p = box(s), q = box(s10.get(`Text ${b}`)); return place(s, [p[0], q[1], p[2], q[3]]); }));
s10.name('Shape 35', 'x:lesson2').save();

for (const p of Object.keys(z)) {
  if (/^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(p)) z[p] = strToU8(strFromU8(z[p]).replace(/<a:t>[^<]*<\/a:t>/g, '<a:t>Sources</a:t>'));
  if (/^ppt\/slides\/slide\d+\.xml$/.test(p)) z[p] = strToU8(strFromU8(z[p]).replace(/<a:t>Vendor footprint:<\/a:t>/, '<a:t>Vendor footprint:</a:t>'));
}
z['docProps/core.xml'] = strToU8(strFromU8(z['docProps/core.xml']).replace(/<dc:title>[^<]*/, '<dc:title>TRAGS Monthly QA/QC Report'));
mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, zipSync(z, { level: 9 }));
console.log('Master written:', out);
