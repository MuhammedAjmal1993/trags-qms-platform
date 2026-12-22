import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { testApp, FULL, without } from '../testkit/app';
import { worklistRoutes } from '../../worker/routes/worklist';
import { statRoutes } from '../../worker/routes/stats';
import { countTasks, groupTasks } from '../../shared/worklist';
import { addDays } from '../../shared/logic';

const T = '2026-12-22', at = (d: string) => mock.timers.setTime(Date.parse(d + 'T09:00:00Z'));
mock.timers.enable({ apis: ['Date'], now: Date.parse(T + 'T09:00:00Z') });
const app = () => testApp([['/api/worklist', worklistRoutes], ['/api/stats', statRoutes]]);
const tasks = async (t: ReturnType<typeof testApp>) => { const r = await t.call('GET', '/api/worklist/tasks'); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const nos = (b: any) => b.tasks.map((x: any) => x.no);

test('one row of each kind just inside and just outside its limit', async () => {
  const t = app(), d = (n: number) => addDays(T, n);
  await t.add('AUD', [{ report_no: 'A-in', plan_date: d(30), status: 'Planned' }, { report_no: 'A-out', plan_date: d(31), status: 'Planned' }, { report_no: 'A-post', plan_date: d(-3), status: 'Postponed' }]);
  await t.add('FND', [{ report_no: 'F-in', finding_no: '1', finding_type: 'NCR', issue_date: d(-60), status: 'Open', description: 'x' }, { report_no: 'F-out', finding_no: '1', finding_type: 'NCR', issue_date: d(-59), status: 'Open', description: 'x' }]);
  await t.add('TRN', [{ subject: 'T-in', plan_date: d(30), status: 'Planned' }, { subject: 'T-out', plan_date: d(31), status: 'Planned' }]);
  await t.add('MRA', [{ action_no: 'M-in', action: 'x', target: d(30), status: 'Open' }, { action_no: 'M-out', action: 'x', target: d(31), status: 'Open' }]);
  await t.add('CRT', [{ certificate: 'C', cert_no: 'C-in', expiry_date: d(120), status: 'ACTIVE' }, { certificate: 'C', cert_no: 'C-out', expiry_date: d(121), status: 'ACTIVE' }]);
  await t.add('ITT', [{ action: 'I-none', status: 'Not started' }, { action: 'I-out', target: d(31), status: 'Open' }]);
  const ins = (no: string, st: string, exp: string | null, rev: string | null) => t.raw.prepare("INSERT INTO documents (doc_no, title, status, expiry_date, review_date) VALUES (?,?,?,?,?)").run(no, no, st, exp, rev);
  ins('D-in', 'Current', null, d(120)); ins('D-out', 'Current', null, d(121)); ins('D-gone', 'Withdrawn', null, d(1)); ins('C-in', 'Current', d(120), null);
  const b = await tasks(t), key = b.tasks.map((x: any) => `${x.kind} ${x.no || x.text}`).join('|');
  for (const w of ['audit A-in', 'finding F-in / 1', 'mrm M-in', 'certificate C-in', 'document D-in']) assert.equal(key.split(w).length - 1, 1, `${w} in ${key}`);
  assert.equal(b.tasks.filter((x: any) => x.kind === 'training').length, 1); assert.equal(b.tasks.filter((x: any) => x.kind === 'transition').length, 1);
  assert.doesNotMatch(key, /-out|-gone|-post/);
  const g = groupTasks(b.tasks); assert.equal(g.at(-1)![0], 'No date'); assert.equal(g.at(-1)![1][0].days, null); assert.equal(countTasks(b.tasks).transition.overdue, 0);
});
test('overdue audits, findings, trainings and MRM actions equal those of the home page', async () => {
  const t = app(), f = (n: string, days: number, extra = {}) => ({ report_no: n, finding_no: '1', finding_type: 'OBSERVATION', issue_date: addDays(T, days), status: 'Open', description: 'x', ...extra });
  await t.add('FND', [f('old', -100, { ca_target: addDays(T, 30) }), f('target', -10, { ca_target: addDays(T, -1) }), f('afi', -200, { finding_type: 'AFI' }), f('tbc', -89, { ca_target: 'TBC' }), f('tbc2', -91, { ca_target: 'TBC' })]);
  await t.add('AUD', [{ report_no: 'today', plan_date: T, status: 'Planned' }, { report_no: 'late', plan_date: addDays(T, -1), status: 'Planned' }]);
  await t.add('TRN', [{ subject: 'today', plan_date: T, status: 'Planned' }, { subject: 'late', plan_date: addDays(T, -1), status: 'Planned' }]);
  await t.add('MRA', [{ action_no: '1', action: 'x', target: T, status: 'Open' }, { action_no: '2', action: 'x', target: addDays(T, -1), status: 'Open' }]);
  const b = await tasks(t), c = countTasks(b.tasks), h = (await t.call('GET', '/api/stats/home')).body;
  assert.deepEqual(h.overdue, { audit: 1, finding: 3, training: 1, mrm: 1 });
  assert.deepEqual({ audit: c.audit.overdue, finding: c.finding.overdue, training: c.training.overdue, mrm: c.mrm.overdue }, h.overdue);
  assert.equal(h.pending.overdueFindings.length, 3); assert.equal(h.pending.audits.length, 1);
  assert.equal(b.tasks.find((x: any) => x.no.startsWith('tbc') && x.days > 0).days, 1);
  assert.equal(b.tasks.find((x: any) => x.no.startsWith('afi')).due, null);
});
test('each user gets only the own list, in any order', async () => {
  const t = app(); await t.add('AUD', [{ report_no: 'A1', plan_date: T, status: 'Planned', won: '2350040' }, { report_no: 'A2', plan_date: T, status: 'Planned', won: '2350041' }]); await t.add('MRA', [{ action_no: 'M1', action: 'x', target: T, status: 'Open' }]);
  const all = async () => { t.user.permissions = FULL; t.user.wons = null; assert.equal((await tasks(t)).tasks.length, 3); }, few = async () => { t.user.permissions = without('audits'); assert.deepEqual((await tasks(t)).tasks.map((x: any) => x.kind), ['mrm']); }, one = async () => { t.user.permissions = FULL; t.user.wons = ['2350040']; assert.deepEqual(nos(await tasks(t)), ['A1']); };
  await all(); await few(); await one(); await all(); await few(); await one();
});
test('after the turn of the year: 5 January 2027', async () => {
  const t = app(); at('2027-01-05');
  await t.add('MRA', [{ action_no: 'M', action: 'x', raised_date: '2026-10-20', target: '2027-01-02', status: 'Open' }]); await t.add('CRT', [{ certificate: 'C', cert_no: 'C', issue_date: '2024-02-01', expiry_date: '2027-02-01', status: 'ACTIVE' }]);
  await t.add('FND', [{ report_no: 'F', finding_no: '1', finding_type: 'NCR', issue_date: '2026-06-01', status: 'Open', description: 'x' }, { report_no: 'G', finding_no: '1', finding_type: 'NCR', issue_date: '2025-06-01', status: 'Open', description: 'x' }]); await t.add('AUD', [{ report_no: 'A', plan_date: '2026-12-01', status: 'Planned' }]);
  const b = await tasks(t), h = (await t.call('GET', '/api/stats/home')).body, p = (await t.call('GET', '/api/worklist/pdca')).body;
  assert.deepEqual(b.tasks.map((x: any) => x.kind).sort(), ['certificate', 'finding', 'mrm']); assert.deepEqual(h.overdue, { audit: 0, finding: 1, training: 0, mrm: 1 }); assert.deepEqual(b.earlier, [{ register: 'AUD', n: 1 }]);
  assert.ok(p.items.some((i: any) => i.register === 'MRA' && i.waits === 'Action is overdue')); assert.ok(p.items.some((i: any) => i.register === 'FND')); assert.deepEqual(p.earlier, b.earlier);
  at(T);
});
