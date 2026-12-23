import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { hasResult, rhythm, secondThursday, typedDate } from '../../shared/calendar';
import { toIsoDate } from '../../shared/logic';
import { pdcaOf } from '../../shared/pdca';
import { testApp, without } from '../testkit/app';
import { worklistRoutes } from '../../worker/routes/worklist';

mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-22T09:00:00Z') });
const cal = async (t: ReturnType<typeof testApp>, y: number) => { const r = await t.call('GET', `/api/worklist/calendar?year=${y}`); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.items as any[]; };
const app = () => testApp([['/api/worklist', worklistRoutes]]);

test('the monthly update is on the second Thursday', () => { assert.equal(secondThursday(2027, 1), '2027-01-14'); assert.equal(secondThursday(2027, 4), '2027-04-08'); assert.equal(rhythm(2027).filter((r) => r.kind === 'update').length, 12); });
test('the policy review is listed in 2028 and not in 2027', () => { assert.ok(rhythm(2028).some((r) => r.kind === 'policy' && r.date === '2028-06-01' && r.exact)); assert.ok(!rhythm(2027).some((r) => r.kind === 'policy')); });
test('typed dates: a day, a month, or nothing', () => {
  assert.deepEqual(typedDate('2026-09-17', toIsoDate), { date: '2026-09-17', exact: true });
  for (const v of ['Sep 2026', 'September-26', '2026-09', '09/2026']) assert.deepEqual(typedDate(v, toIsoDate), { date: '2026-09-01', exact: false }, v);
  for (const v of ['Ongoing', 'TBC', '', null, '13/2026']) assert.equal(typedDate(v, toIsoDate), null, String(v));
});
const march = (items: any[]) => items.filter((i) => i.kind === 'mrm' && i.date?.startsWith('2026-03') && i.id === null).length;
test('an MRM held in March removes the planned March entry; February and cancelled ones do not', async () => {
  for (const [row, left] of [[{ mrm_no: 'M1', actual_date: '2026-03-10', status: 'Held' }, 0], [{ mrm_no: 'M1', actual_date: '2026-02-10', status: 'Held' }, 1], [{ mrm_no: 'M1', planned_date: '2026-03-10', status: 'Cancelled' }, 1]] as const) { const t = app(); await t.add('MRM', [row]); assert.equal(march(await cal(t, 2026)), left, JSON.stringify(row)); }
});
test('a client visit in November leaves World Quality Week; the event itself replaces it', async () => {
  const week = (l: any[]) => l.filter((i) => i.kind === 'week' && i.id === null).length, t = app();
  await t.add('EVT', [{ title: 'Visit', type: 'Client Visit', date: '2026-11-05', status: 'Completed' }]); assert.equal(week(await cal(t, 2026)), 1);
  await t.add('EVT', [{ title: 'WQW', type: 'World Quality Week', date: '2026-11-09', status: 'Completed' }]); assert.equal(week(await cal(t, 2026)), 0);
});
test('certificate dates: a day, a month, unclear text, and DNV', async () => {
  const t = app();
  await t.add('CRT', [{ certificate: 'ISO 9001', cert_no: 'C1', body: 'DNV', expiry_date: '2026-06-23', next_surveillance: 'Ongoing', status: 'ACTIVE' }, { certificate: 'QCS', cert_no: 'C2', body: 'KVQA', next_surveillance: 'Sep 2026', recert_due: '2026-10-16', status: 'ACTIVE' }]);
  const c = (await cal(t, 2026)).filter((i) => i.register === 'CRT');
  assert.deepEqual(c.map((i) => [i.date, i.exact, i.kind]).sort(), [['2026-06-23', true, 'dnv'], ['2026-09-01', false, 'certificate'], ['2026-10-16', true, 'certificate'], [null, false, 'dnv']].sort());
});
test('a year outside 2015 to 2100 is refused', async () => { const t = app(); for (const y of ['2014', '2101', 'abc', '2026.5']) assert.equal((await t.call('GET', '/api/worklist/calendar?year=' + y)).status, 400, y); });
test('the calendar shows only registers of the rights', async () => { const t = app(); await t.add('AUD', [{ report_no: 'A1', plan_date: '2026-03-01', status: 'Planned' }]); assert.ok((await cal(t, 2026)).some((i) => i.kind === 'audit')); t.user.permissions = without('audits'); assert.ok(!(await cal(t, 2026)).some((i) => i.kind === 'audit')); });

test('the PDCA counts equal pdcaOf over the same rows', async () => {
  const t = app();
  await t.add('AUD', [{ report_no: 'A1', plan_date: '2026-03-01', actual_date: '2026-03-02', status: 'Conducted' }, { report_no: 'A2', plan_date: '2026-03-01', actual_date: '2026-03-02', status: 'Conducted' }, { report_no: 'A3', plan_date: '2026-12-30', status: 'Planned' }]);
  const base = { issue_date: '2026-03-02', description: 'long text' };
  await t.add('FND', [{ ...base, report_no: 'A1', finding_no: '1', finding_type: 'NCR', status: 'Open', won: '2350040', process: 'Welding' }, { ...base, report_no: 'A2', finding_no: '1', finding_type: 'NCR', status: 'Closed', root_cause: 'r', corrective_action: 'c' }, { ...base, report_no: 'A2', finding_no: '2', finding_type: 'OBSERVATION', status: 'Closed' }]);
  await t.add('RSK', [{ uid: 'R1', id_date: '2021-01-01', description: 'old risk', status: 'Open' }]); await t.add('ITT', [{ action: 'gap', status: 'Not started' }]);
  const { items } = (await t.call('GET', '/api/worklist/pdca')).body, want: string[] = [];
  for (const r of t.raw.prepare('SELECT id, register, report_no, data FROM records').all() as any[]) { const p = pdcaOf(r.register, { ...JSON.parse(r.data), open_findings: r.report_no === 'A1' ? 1 : 0 }, '2026-12-22'); if (p && p.step !== 'DONE') want.push(`${r.id} ${p.step} ${p.waits}`); }
  assert.deepEqual(items.map((i: any) => `${i.id} ${i.step} ${i.waits}`).sort(), want.sort()); assert.equal(want.length, 6);
});
test('fixed dates and expiries are never counted as passed without a result', () => {
  const i = (kind: string, id: number | null) => hasResult({ kind, id } as any); for (const k of ['audit', 'training', 'event', 'mrm', 'action', 'week']) assert.equal(i(k, 1), true, k);
  for (const k of ['update', 'policy', 'certificate', 'dnv', 'document']) assert.equal(i(k, 1), false, k); assert.equal(i('mrm', null), false);
});
test('the monthly update opens the report in the PowerPoint format', async () => { const u = (await cal(app(), 2026)).filter((x) => x.kind === 'update'); assert.equal(u.length, 12); assert.ok(u.every((x) => x.to === '/reports?tab=powerpoint')); });
