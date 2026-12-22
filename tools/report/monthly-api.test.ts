import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Hono } from 'hono';
import { testDb } from '../testkit/d1';
import { bulkUpsert } from '../../worker/routes/records';
import { getConfig, HttpError } from '../../worker/lib';
import { bumpVersion } from '../../worker/cache';
import { monthlyRoutes } from '../../worker/routes/monthly';
import { savePlanBaseline } from '../../worker/monthly';

const ALL = { reports: ['view', 'create', 'edit', 'export', 'approve'] };
function setup(permissions: Record<string, string[]> = ALL) {
  const t = testDb(); const env: any = { DB: t.DB };
  const app = new Hono<any>();
  app.use('*', async (c, next) => { c.set('user', { id: 1, name: 'Tester', email: '', role: 'x', permissions } as any); await next(); if (c.req.method !== 'GET') await bumpVersion(c.env); });
  app.onError((e, c) => c.json({ error: e.message }, (e instanceof HttpError ? e.status : 500) as any));
  app.route('/api/monthly', monthlyRoutes);
  const call = async (method: string, path: string, body?: unknown) => { const r = await app.request(`/api/monthly${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }) }, env); return { status: r.status, body: (await r.json()) as any }; };
  const add = async (code: string, rows: Record<string, unknown>[]) => bulkUpsert(env, await getConfig(env, code), rows, 'upsert', null, null).then(() => bumpVersion(env));
  return { ...t, env, call, add };
}
const finding = (n: number, o = {}) => ({ uid: `${n}-02-26`, finding_no: `F-${n}`, report_no: `R-${n}`, finding_type: 'OBSERVATION', sub_category: 'Surveillance', issue_date: '2026-11-10', status: 'Open', ...o });

test('the report is calculated from the records in the database', async () => {
  const t = setup();
  await t.add('FND', [finding(1), finding(2, { finding_type: 'NCR', issue_date: '2026-10-10' }), finding(3, { status: 'Closed', closeout_date: '2026-11-20' })]);
  await t.add('AUD', [{ uid: '1-01-26', report_no: 'A-1', sub_category: 'Audit', plan_date: '2026-11-05', actual_date: '2026-11-06', status: 'Completed' }]);
  await t.add('WRR', [{ uid: '1-07-26', welder_id: 'T-1', input_date: '2026-10-05', site: 'Fab.Shop', won: '2410001', joints_welded: 10, joints_rt: 5, joints_acc: 4, films_rt: 20, films_rej: 1 }]);
  await t.add('RFI', [{ rfi_no: 'RFI-1', rfi_date: '2026-07-01', discipline: 'Civil', status: 'Approved' }]);
  const { status, body } = await t.call('GET', '/2026-11?cutoff=2026-12-06'); assert.equal(status, 200, body.error);
  const f = body.report.figures, v = (k: string) => f[k].value;
  assert.deepEqual([v('findings.total'), v('findings.closed'), v('audits.planned'), v('audits.conducted'), v('weld.joints'), v('weld.joint_rate'), v('rfi.ytd')], [2, 1, 1, 1, 10, 0.2, 1]);
  assert.equal(f['weld.joints'].period, '2026-10'); assert.deepEqual(body.report.lists.trend.map((x: any) => x.value), [0, 0, 0, 0, 1, 2]); assert.equal(f['findings.total'].ids.length, 2);
  assert.equal(body.baseline, null); assert.deepEqual(body.texts, {}); assert.ok(body.sources.some((s: any) => s.code === 'WRR'));
});
test('issue numbers count up, and an issued report never changes', async () => {
  const t = setup(); await t.add('FND', [finding(1)]);
  await t.call('PUT', '/2026-11/text', { field: 'awards.note', value: 'Presented by the GM' });
  const a = await t.call('POST', '/2026-11/issue', { cutoff: '2026-12-06' }); assert.equal(a.status, 200, a.body.error); assert.equal(a.body.issue_no, 1);
  await t.add('FND', [finding(2)]); await t.call('PUT', '/2026-11/text', { field: 'awards.note', value: 'Later words' });
  const b = await t.call('POST', '/2026-11/issue', { cutoff: '2026-12-06' }); assert.equal(b.body.issue_no, 2);
  const one = (await t.call('GET', `/issue/${a.body.id}`)).body, two = (await t.call('GET', `/issue/${b.body.id}`)).body;
  assert.deepEqual([one.report.figures['findings.total'].value, two.report.figures['findings.total'].value], [1, 2]);
  assert.deepEqual([one.texts['awards.note'], two.texts['awards.note']], ['Presented by the GM', 'Later words']);
  assert.ok('outcomes.1' in one.texts, 'proposed texts are saved too'); assert.equal(one.issued_by, 'Tester');
  const list = (await t.call('GET', '/2026-11/issues')).body; assert.deepEqual(list.map((x: any) => x.issue_no), [2, 1]);
});
test('own words are saved per month; an empty reset brings the proposal back', async () => {
  const t = setup();
  await t.call('PUT', '/2026-11/text', { field: 'outcomes.1.text', value: 'Mine' }); await t.call('PUT', '/2026-11/text', { field: 'awards.note', value: '' });
  assert.deepEqual((await t.call('GET', '/2026-11')).body.texts, { 'awards.note': '', 'outcomes.1.text': 'Mine' }); assert.deepEqual((await t.call('GET', '/2026-10')).body.texts, {});
  await t.call('PUT', '/2026-11/text', { field: 'outcomes.1.text', value: null }); assert.deepEqual((await t.call('GET', '/2026-11')).body.texts, { 'awards.note': '' });
});
test('a figure cannot be saved as a text', async () => assert.equal((await setup().call('PUT', '/2026-11/text', { field: 'kpi.findings', value: '1' })).status, 400));
test('a wrong month or cut-off is refused', async () => {
  const t = setup(); for (const p of ['/2026-13', '/2026-1', '/abc', '/2026-11?cutoff=yesterday', '/2026-11?cutoff=2026-02-31']) assert.equal((await t.call('GET', p)).status, 400, p);
  assert.equal((await t.call('POST', '/2026-11/issue', { cutoff: '2026-10-31' })).status, 400, 'cut-off before the month'); assert.equal((await t.call('GET', '/issue/99')).status, 404);
});
test('rights: view to see, edit to write, approve to issue', async () => {
  assert.equal((await setup({ findings: ['view'] }).call('GET', '/2026-11')).status, 403);
  const v = setup({ reports: ['view', 'export'] }); assert.equal((await v.call('GET', '/2026-11')).status, 200);
  assert.equal((await v.call('PUT', '/2026-11/text', { field: 'awards.note', value: 'x' })).status, 403); assert.equal((await v.call('POST', '/2026-11/issue', {})).status, 403);
  assert.equal((await setup({ reports: ['view', 'edit'] }).call('POST', '/2026-11/issue', { cutoff: '2026-12-06' })).status, 403);
});
test('the plan of the month is saved once, in the first days, and keeps a moved audit in the count', async () => {
  const t = setup(); const audit = (n: number, plan: string) => ({ uid: `${n}-01-26`, sub_category: 'Audit', plan_date: plan, status: 'Planned' });
  await t.add('AUD', [audit(1, '2026-11-05'), audit(2, '2026-11-20'), audit(3, '2026-12-05')]);
  await savePlanBaseline(t.env, new Date('2026-10-31T20:59:00Z')); assert.equal((await t.call('GET', '/2026-11')).body.baseline, null);
  await savePlanBaseline(t.env, new Date('2026-10-31T21:01:00Z')); // 1 Nov, 00:01 in Qatar
  t.raw.exec("UPDATE records SET plan_date = '2026-12-20' WHERE uid = '2-01-26'"); await savePlanBaseline(t.env, new Date('2026-11-01T06:00:00Z'));
  const { body } = await t.call('GET', '/2026-11?cutoff=2026-12-06'); assert.equal(body.baseline.count, 2); assert.equal(body.report.figures['audits.planned'].value, 2);
  await savePlanBaseline(t.env, new Date('2026-12-15T06:00:00Z')); assert.equal((await t.call('GET', '/2026-12')).body.baseline, null, 'too late in the month to be the plan');
});
test('the file of an issue is stored once', async () => {
  const t = setup(); const id = (await t.call('POST', '/2026-11/issue', { cutoff: '2026-12-06' })).body.id; const send = async (n: number) => { const fd = new FormData(); fd.append('file', new File([new Uint8Array([80, 75, 3, 4, n])], 'r.pptx')); return fd; };
  const app = async (n: number) => { const a = new Hono<any>(); a.use('*', async (c, next) => { c.set('user', { id: 1, name: 'T', permissions: ALL } as any); await next(); }); a.onError((e, c) => c.json({}, (e as any).status ?? 500)); a.route('/', monthlyRoutes); return (await a.request(`/issue/${id}/file`, { method: 'POST', body: await send(n) }, t.env)).status; };
  assert.equal(await app(1), 200); assert.equal(await app(2), 409); assert.match((await t.call('GET', `/issue/${id}`)).body.file, /^reports\//);
});
