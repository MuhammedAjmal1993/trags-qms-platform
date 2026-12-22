import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';
import { REGISTERS } from '../../shared/registers';

const load = (src: string) => { const w: any = {}; runInNewContext(src, { window: w }); return w.QMENU; };
const now = load(readFileSync('public/qms/menu.js', 'utf8')), old = load(execSync('git show b2f38a7:public/qms/menu.js', { encoding: 'utf8' }));
const app = readFileSync('src/App.tsx', 'utf8'), pages = readFileSync('public/qms/pages.js', 'utf8') + readFileSync('public/qms/analysis.js', 'utf8');
const hubs = (m: any) => Object.entries<any>(m.HUBS);

test('every hub stands in exactly one group', () => { const all = now.NAV.flatMap((g: any) => g[1]); assert.deepEqual([...all].sort(), Object.keys(now.HUBS).sort()); assert.equal(new Set(all).size, all.length); assert.ok(Object.keys(old.HUBS).every((k) => now.HUBS[k])); });
test('every register is in one hub', () => { const regs = hubs(now).flatMap(([, h]) => (h.regs || []).map((r: any) => r[0])); assert.equal(new Set(regs).size, regs.length); assert.deepEqual(REGISTERS.map((r) => r.code).filter((c) => !regs.includes(c) && c !== 'TLB'), []); });
test('every former address still opens', () => {
  for (const [k, h] of hubs(old)) {
    for (const t of h.tabs || []) { const a = `${k}/${t[0]}`, to = now.MOVED[a] || a, [hub, tab] = to.split('/'); assert.ok(now.HUBS[hub].tabs.some((x: any) => x[0] === tab), a); assert.ok(pages.includes(`PAGES['${to}']`), `${to} has a page`); }
    for (const p of h.pages || []) { const path = p[1].split('?')[0]; assert.ok(path.startsWith('/app/') || app.includes(`path="${path}"`), path); }
    for (const r of h.regs || []) assert.ok(now.hubOf(`/r/${r[0]}`), r[0]);
  }
  for (const [, h] of hubs(now)) if (h.href) assert.ok(app.includes(`path="${h.href}"`), h.href);
});
test('moved entries stand in their new hub', () => { for (const [c, k] of [['RSK', 'audit'], ['OPP', 'audit'], ['WLD', 'people'], ['WQT', 'people'], ['DOS', 'wo'], ['SIN', 'wo']]) assert.equal(now.hubOf(`/r/${c}`), k, c); assert.equal(now.hubOf('/tasks'), 'tasks'); });
test('rights stay as they were for moved tabs', () => {
  const tabs = (hub: string, ...m: string[]) => [...now.tabsOf(now.HUBS[hub], (x: string) => m.includes(x))].map((t: any) => t[0]);
  assert.deepEqual(tabs('people', 'inspections'), ['card', 'welders']); assert.deepEqual(tabs('people', 'people'), ['training', 'org', 'team']); assert.deepEqual(tabs('audit', 'plans'), ['risk']); assert.equal(now.shows(now.HUBS.people, (x: string) => x === 'inspections'), true); assert.equal(now.shows(now.HUBS.people, () => false), false);
});
test('no code still uses an old address', () => { for (const a of Object.keys(now.MOVED)) assert.ok(!pages.includes(a) && !readFileSync('public/qms/core.js', 'utf8').includes(`'${a}'`), a); });
