import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';
import { REGISTERS } from '../../shared/registers';

// The arrangement of 22-Dec-2026 (325ea39) is the one the user chose. New pages are added to it, nothing in it is moved or left out.
const AT = '325ea39', show = (f: string) => execSync(`git show ${AT}:${f}`, { encoding: 'utf8', maxBuffer: 1 << 26 });
const load = (src: string) => { const w: any = {}; runInNewContext(src, { window: w }); return w.QMENU; };
const plain = (x: unknown) => JSON.parse(JSON.stringify(x ?? null));
const now = load(readFileSync('public/qms/menu.js', 'utf8')), old = load(show('public/qms/menu.js'));
const app = readFileSync('src/App.tsx', 'utf8'), pages = readFileSync('public/qms/pages.js', 'utf8') + readFileSync('public/qms/analysis.js', 'utf8');
const hubs = (m: any) => Object.entries<any>(m.HUBS);

test('menu groups, hubs and their order are those of 22 December', () => { assert.deepEqual(plain(now.NAV), plain(old.NAV)); assert.deepEqual(Object.keys(now.HUBS), Object.keys(old.HUBS)); });
test('every hub keeps its name, colours, dashboards and registers', () => { for (const [k, h] of hubs(old)) for (const f of ['t', 'c', 'g', 'i', 'm', 'd', 'href', 'tabs', 'regs', 'also']) assert.deepEqual(plain(now.HUBS[k][f]), plain(h[f]), `${k}.${f}`); });
test('working pages come first as before, new ones after them', () => { for (const [k, h] of hubs(old)) assert.deepEqual(plain((now.HUBS[k].pages || []).slice(0, (h.pages || []).length)), plain(h.pages || []), k); });
test('every page added since then is in the menu', () => { const all = hubs(now).flatMap(([, h]) => (h.pages || []).map((p: any) => p[1])); for (const p of ['/tasks', '/calendar', '/pdca', '/formats', '/unlinked', '/sync']) assert.ok(all.includes(p), p); });
test('every register is in one hub', () => { const regs = hubs(now).flatMap(([, h]) => (h.regs || []).map((r: any) => r[0])); assert.equal(new Set(regs).size, regs.length); assert.deepEqual(REGISTERS.map((r) => r.code).filter((c) => !regs.includes(c) && c !== 'TLB'), []); });
test('every address of the menu opens a page', () => {
  for (const [k, h] of hubs(now)) {
    for (const t of h.tabs || []) assert.ok(pages.includes(`PAGES['${k}/${t[0]}']`), `${k}/${t[0]}`);
    for (const p of h.pages || []) { const path = p[1].split('?')[0]; assert.ok(path.startsWith('/app/') || app.includes(`path="${path}"`), path); }
    if (h.href) assert.ok(app.includes(`path="${h.href}"`), h.href);
  }
});
test('the addresses of the morning of 23 December lead to the dashboards', () => {
  assert.deepEqual(Object.keys(now.MOVED), ['audit/risk', 'people/card', 'people/welders']);
  for (const [from, to] of Object.entries<string>(now.MOVED)) { const [hub, tab] = to.split('/'); assert.ok(now.HUBS[hub].tabs.some((x: any) => x[0] === tab), to); assert.ok(!pages.includes(from) && !readFileSync('public/qms/core.js', 'utf8').includes(`'${from}'`), from); }
});
test('new pages stand under their hub, and tasks stay open to a user without the dashboards', () => {
  for (const [p, k] of [['/tasks', 'home'], ['/calendar', 'home'], ['/pdca', 'home'], ['/formats/F21', 'plans'], ['/unlinked', 'reports'], ['/sync', 'tools'], ['/r/RSK', 'plans'], ['/r/WLD', 'insp']]) assert.equal(now.hubOf(p), k, p);
  assert.equal(now.shows(now.HUBS.home, () => false), true); assert.equal(now.shows(now.HUBS.insp, () => false), false);
});
// What a page of 22 December showed stays on it: names of cards, tiles, buttons and columns, taken from the code of that day.
test('no title, tile or button of the dashboards of 22 December is missing', () => {
  const titles = (s: string) => new Set([...s.matchAll(/(?:card|live)\((['"`])([^'"`$]{3,})\1/g), ...s.matchAll(/\bt:(['"`])([^'"`$]{3,})\1/g), ...s.matchAll(/\[(['"`])([A-Z][^'"`$]{3,})\1,/g), ...s.matchAll(/\bl:(['"`])([^'"`$]{2,})\1/g)].map((m) => m[2]));
  for (const f of ['pages.js', 'analysis.js', 'app.js']) { const have = titles(readFileSync(`public/qms/${f}`, 'utf8')); assert.deepEqual([...titles(show(`public/qms/${f}`))].filter((t) => !have.has(t)), [], f); }
});
// The same for the registers and working pages: every fixed text of a button, heading, tab or field of that day is still in the code.
test('no text of the registers and working pages of 22 December is missing', () => {
  const list = (cmd: string) => execSync(cmd, { encoding: 'utf8' }).split(/\r?\n/).filter((f) => f.endsWith('.tsx'));
  const texts = (s: string) => [...s.matchAll(/[>}]\s*([A-Z+][^<>{}\n]{2,70}?)\s*[<{]/g), ...s.matchAll(/(?:aria-label|placeholder|title|label|t|l)=(["'])([A-Z][^"'<>{}]{2,60})\1/g)].map((m) => (m[2] ?? m[1]).trim());
  const have = list('git ls-files -co --exclude-standard src').map((f) => readFileSync(f, 'utf8')).join('\n').replace(/\s+/g, ' ');
  // Said in other words since then; the information itself is on the page.
  const REWORDED = ['TRAGS QC Monthly Report for any period, register exports, NCR / observation lists and audit reports.'];
  const lost: string[] = [];
  for (const f of list(`git ls-tree -r --name-only ${AT} src`)) { if (f === 'src/pages/Home.tsx') continue; for (const t of texts(show(f))) if (!have.includes(t.replace(/\s+/g, ' ')) && !REWORDED.includes(t)) lost.push(`${f}: ${t}`); }
  assert.deepEqual(lost, []);
});
// ---- review of the restored design, 23-Dec-2026 ----
test('a page stays the current one when its address carries a month, a filter or a tab', () => {
  const at = (k: string, path: string, search = '') => now.pageAt(now.HUBS[k].pages, path, search);
  assert.equal(at('home', '/calendar', '?month=2026-03'), '/calendar'); assert.equal(at('home', '/tasks', '?track=QMS'), '/tasks'); assert.equal(at('home', '/app/home'), null);
  for (const q of ['', '?tab=powerpoint', '?tab=exports']) assert.equal(at('reports', '/reports', q), '/reports');
  assert.equal(at('plans', '/documents'), '/documents'); assert.equal(at('plans', '/documents', '?tab=cert'), '/documents?tab=cert'); assert.equal(at('plans', '/documents', '?tab=cert&q=x'), '/documents?tab=cert'); assert.equal(at('plans', '/documents', '?q=x'), '/documents');
  assert.equal(at('plans', '/formats/F21', '?from=FND:1'), '/formats');
});
test('the search offers each page once and only with its right', () => {
  const all = now.searchPages(() => true).map((x: any) => x.p[1]); assert.equal(new Set(all).size, all.length); for (const p of ['/formats', '/sync', '/tasks']) assert.ok(all.includes(p), p);
  const viewer = now.searchPages((m: string) => m !== 'admin').map((x: any) => x.p[1]); for (const p of ['/sync', '/admin']) assert.ok(!viewer.includes(p), p); assert.ok(viewer.includes('/tasks'));
});
test('the page of recurring issues is offered only with the right to the insights', () => { assert.ok(!now.searchPages((m: string) => m !== 'insights').some((x: any) => x.p[1] === '/insights')); });
