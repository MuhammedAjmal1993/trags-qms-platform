import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { formatIdOf } from '../../src/lib/formats';

// A document or form opens itself, never a page about something else (reported 23-Dec-2026).
const src = (f: string) => readFileSync(f, 'utf8'), pages = src('public/qms/pages.js'), app = src('src/App.tsx');
const w: any = {}; runInNewContext(src('public/qms/menu.js'), { window: w }); const M = w.QMENU;
const index = JSON.parse(src('public/import/formats/index.json')).formats as { id: string }[], ids = new Set(index.map((f) => f.id));
const page = (k: string) => { const a = pages.indexOf(`PAGES['${k}']=`); assert.ok(a > 0, k); return pages.slice(a, pages.indexOf('\nPAGES', a + 10)); };

test('a procedure opens its own document, and its dashboard only by the button of that name', () => {
  const p = page('plans/docs'); assert.ok(p.includes('href="/doc/${c[0]}"')); assert.ok(app.includes('path="/doc/:no"'));
  assert.equal((p.match(/href="\/app\/\$\{c\[5\]\}"[^>]*>([^<]*)</) || [])[1], 'Dashboard');
});
test('each controlled form opens its own format', () => {
  const list = [...page('plans/docs').matchAll(/\['(F\d+) R\d+','[^']+','#\w+','([^']+)'\]/g)]; assert.equal(list.length, 3);
  for (const [, id, to] of list) { assert.equal(to, `/formats/${id}`); assert.ok(ids.has(id), id); }
});
test('the format library stands on the page of procedures and forms', () => { assert.ok(page('plans/docs').includes("card('Format library'")); assert.ok(pages.includes("PAGES_BIND['plans/docs']")); assert.ok(index.length >= 444); });
test('no button of a form leads to the monthly report', () => { assert.ok(!/location\.href='\/reports'/.test(pages)); });
test('the search opens the document or format it names', () => { assert.ok(/add\('Procedure',[^\n]*'\/doc\/'\+c\[0\]/.test(pages)); assert.ok(/add\('Form',f\.id[^\n]*'\/formats\/'/.test(pages)); });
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
