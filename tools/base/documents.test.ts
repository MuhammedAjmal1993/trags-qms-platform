import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { docPath, formatIdOf } from '../../src/lib/formats';

// A document or form opens itself, never a page about something else (reported 23-Dec-2026).
const src = (f: string) => readFileSync(f, 'utf8'), pages = src('public/qms/pages.js'), app = src('src/App.tsx');
const w: any = {}; runInNewContext(src('public/qms/menu.js'), { window: w }); const M = w.QMENU;
const index = JSON.parse(src('public/import/formats/index.json')).formats as { id: string }[], ids = new Set(index.map((f) => f.id));
const page = (k: string) => { const a = pages.indexOf(`PAGES['${k}']=`); assert.ok(a > 0, k); return pages.slice(a, pages.indexOf('\nPAGES', a + 10)); };

test('a procedure opens its own document, and its dashboard only by the button of that name', () => {
  const p = page('plans/docs'); assert.ok(p.includes("${see?'/doc/'+c[0]:'/app/'+c[5]}")); assert.ok(p.includes("see=canM('documents')")); assert.ok(app.includes('path="/doc/:no"'));
  assert.equal((p.match(/href="\/app\/\$\{c\[5\]\}"[^>]*>([^<]*)</) || [])[1], 'Dashboard');
});
test('each controlled form opens its own format', () => {
  const list = [...page('plans/docs').matchAll(/\['(F\d+) R\d+','[^']+','#\w+','([^']+)'\]/g)]; assert.equal(list.length, 3);
  for (const [, id, to] of list) { assert.equal(to, `/formats/${id}`); assert.ok(ids.has(id), id); }
});
test('the format library stands on the page of procedures and forms', () => { assert.ok(page('plans/docs').includes("card('Format library'")); assert.ok(pages.includes("PAGES_BIND['plans/docs']")); assert.ok(index.length >= 444); });
test('no button of a form leads to the monthly report', () => { assert.ok(!/location\.href='\/reports'/.test(pages)); });
test('the search opens the document or format it names', () => { assert.ok(/add\('Procedure',[^\n]*see\?'\/doc\/'\+c\[0\]/.test(pages)); assert.ok(/add\('Format',f\.id[^\n]*'\/formats\/'/.test(pages)); });
test('the dashboards named beside the procedures exist', () => {
  for (const [no, to] of Object.entries<string>(M.RELATED)) { const [h, t] = to.split('/'), hub = M.HUBS[h]; assert.ok(hub, `${no} ${to}`); if (t) assert.ok(hub.tabs.some((x: any) => x[0] === t), `${no} ${to}`); }
  for (const p of ['/doc/QSP-07', '/doc/QM-01']) { assert.equal(M.hubOf(p), 'plans'); assert.equal(M.pageAt(M.HUBS.plans.pages, p), '/documents'); }
});
test('the numbers of the document library lead to the formats', () => { for (const [a, b] of [['F03', 'F3'], ['F21', 'F21'], ['Format 67', 'F67'], ['F 254 P', 'F254P'], [null, '']] as const) assert.equal(formatIdOf(a), b); });
// Every fixed address in the dashboards and working pages opens a page of the platform.
test('every fixed address in the code opens a page', () => {
  const routes = [...app.matchAll(/path="([^"]+)"/g)].map((m) => new RegExp(`^${m[1].replace(/:[^/]+/g, '[^/]+').replace(/\*/g, '.*')}$`)), bad: string[] = [];
  const files = ['public/qms/pages.js', 'public/qms/analysis.js', 'public/qms/app.js', 'src/pages/Tasks.tsx', 'src/pages/Pdca.tsx', 'src/pages/QualityCalendar.tsx', 'src/pages/Formats.tsx', 'src/pages/Documents.tsx', 'src/pages/Reports.tsx'];
  for (const f of files) for (const m of src(f).matchAll(/(?:href|to)=\\?"(\/[a-z][^"$`{]*)"/g)) {
    const p = m[1].split(/[?#]/)[0]; if (/^\/(qms|api)\//.test(p)) continue;
    const a = p.match(/^\/app\/([^/]+)(?:\/(.+))?$/);
    if (a ? !(M.HUBS[a[1]] || a[1] === 'upload') || (a[2] && !M.HUBS[a[1]].tabs?.some((t: any) => t[0] === a[2])) : !routes.some((r) => r.test(p))) bad.push(`${f}: ${m[1]}`);
  }
  assert.deepEqual(bad, []);
});
test('the format search understands the usual ways to write a number, a procedure or a title', () => {
  const f = (id: string, title: string, x = {}) => ({ id, no: id.slice(1), title, variant: '', type: 'Report', disc: 'Piping', qsp: '', ...x });
  const L = [f('F3', 'Hydrostatic Testing Report'), f('F21', 'Nonconformity report (NCR)', { qsp: 'QSP-21' }), f('F210', 'Tank report'), f('F253', 'Hydro test pack'), f('F26', 'Audit schedule', { qsp: 'QSP-07' })], find = (q: string) => L.filter((x) => M.formatHit(x, q)).map((x) => x.id);
  for (const q of ['F03', 'f 3', 'F-3', 'format 3']) assert.equal(find(q)[0], 'F3', q);
  assert.deepEqual(find('21'), ['F21', 'F210']); assert.deepEqual(find('hydrotest'), ['F3', 'F253']); assert.deepEqual(find('hydro test'), ['F3', 'F253']);
  for (const q of ['QSP-07', 'qsp 7', 'QSP07']) assert.deepEqual(find(q), ['F26'], q); assert.deepEqual(find('tank report'), ['F210']); assert.equal(find('').length, 5); assert.deepEqual(find('zzz'), []);
});
test('a number that cannot stand in an address is replaced by the id', () => { for (const [d, to] of [[{ doc_no: 'QSP-07', id: 1 }, '/doc/QSP-07'], [{ doc_no: 'QUALITY POLICY', id: 2 }, '/doc/QUALITY%20POLICY'], [{ doc_no: 'N/A', id: 25 }, '/doc/25'], [{ doc_no: null, id: 26 }, '/doc/26']] as const) assert.equal(docPath(d), to); });
