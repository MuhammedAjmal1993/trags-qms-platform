import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Hono } from 'hono';
import { monthlyReport } from '../../shared/monthly';
import { FIGURES, showFigure, figureChanges } from '../../shared/monthly-labels';
import { fontsOf } from '../../src/lib/pptxfill';
import { testDb } from '../testkit/d1';
import { bulkUpsert, recordRoutes } from '../../worker/routes/records';
import { getConfig } from '../../worker/lib';

const none = { AUD: [], FND: [], TRN: [], CFB: [], NFI: [], LLR: [], AWD: [], WRR: [], RFI: [] };
const rep = (rows: object) => monthlyReport({ month: '2026-11', cutoff: '2026-12-06', baseline: null, rows: { ...none, ...rows } });
test('every figure has a name in plain words, and every name has a figure', () => {
  const have = Object.keys(rep({}).figures).sort(), named = FIGURES.map((f) => f.key).sort(); assert.deepEqual(named, have); assert.equal(new Set(FIGURES.map((f) => `${f.group}: ${f.label}`)).size, FIGURES.length);
});
test('figures are shown as people read them', () => {
  const show = (k: string, v: number | null) => showFigure(FIGURES.find((f) => f.key === k)!, v);
  assert.deepEqual([show('findings.closure', 0.379), show('weld.joint_rate', 0.0095), show('weld.rt', 841.9996), show('training.average', 11.625), show('findings.change', -0.607), show('weld.joint_rate', null)], ['37.9%', '0.95%', '842', '11.6', '−60.7%', 'n/a']);
});
test('changes since an issue: only figures that look different', () => {
  const a = rep({ FND: [{ id: 1, finding_type: 'OBS', issue_date: '2026-11-02', status: 'Open' }] }), b = rep({ FND: [{ id: 1, finding_type: 'OBS', issue_date: '2026-11-02', status: 'Closed' }] });
  const c = figureChanges(a.figures, b.figures); assert.ok(c.some((x) => x.key === 'findings.closed' && x.before === '0' && x.after === '1')); assert.ok(!c.some((x) => x.key === 'findings.total')); assert.deepEqual(figureChanges(a.figures, a.figures), []);
});
test('the fonts inside the master can be used for the preview', () => {
  const f = fontsOf(new Uint8Array(readFileSync('public/report/monthly-master.pptx')));
  assert.deepEqual(f.map((x) => `${x.family} ${x.weight}`), ['Inter 400', 'Inter 700', 'Space Grotesk 400', 'Space Grotesk 700']); for (const x of f) assert.deepEqual([...x.data.slice(0, 4)], [0, 1, 0, 0]);
});
test('the records behind a figure can be read by number', async () => {
  const t = testDb(), env: any = { DB: t.DB }; await bulkUpsert(env, await getConfig(env, 'LLR'), [1, 2, 3].map((n) => ({ uid: `${n}`, description: `L${n}`, date: '2026-11-01' })), 'upsert', null, null);
  const app = new Hono<any>(); app.use('*', async (c, next) => { c.set('user', { permissions: { findings: ['view'] } } as any); await next(); }); app.route('/', recordRoutes);
  const r: any = await (await app.request('/records/LLR?ids=1,3', {}, env)).json(); assert.deepEqual(r.rows.map((x: any) => x.id), [1, 3]);
});
