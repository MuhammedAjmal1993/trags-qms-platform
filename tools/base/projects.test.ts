import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testApp, without } from '../testkit/app';
import { recordRoutes } from '../../worker/routes/records';
import { statRoutes } from '../../worker/routes/stats';
import { projectSql } from '../../worker/lib';

test('a user limited to one project gets nothing of another one and cannot save to it', async () => {
  const t = testApp([['/api', recordRoutes]]), row = (n: number, won: string) => ({ report_no: 'R-' + n, finding_no: 'OBS-1', finding_type: 'OBSERVATION', won, issue_date: '2026-03-01', description: 'x', status: 'Open' });
  const [a, b] = await t.add('FND', [row(1, '2350040'), row(2, '2350041')]); t.raw.prepare("INSERT OR IGNORE INTO work_orders (won) VALUES ('2350040'),('2350041')").run();
  const list = async () => (await t.call('GET', '/api/records/FND')).body.rows.map((r: any) => r.id), count = async () => (await t.call('GET', '/api/registers')).body.find((r: any) => r.code === 'FND').count;
  assert.deepEqual(await list(), [a, b]); assert.equal(await count(), 2);
  t.user.wons = ['2350040']; assert.deepEqual(await list(), [a]); assert.equal(await count(), 1); assert.deepEqual((await t.call('GET', '/api/workorders')).body.map((w: any) => w.won), ['2350040']);
  const st = async (m: string, p: string, body?: unknown) => (await t.call(m, p, body)).status;
  assert.equal(await st('GET', `/api/item/${a}`), 200); assert.equal((await t.call('GET', `/api/item/${a}`)).body.error, undefined); for (const [m, p] of [['GET', ''], ['PUT', ''], ['DELETE', ''], ['POST', '/restore']]) assert.equal(await st(m, `/api/item/${b}${p}`, m === 'PUT' ? { remarks: 'x' } : undefined), 404, m + p);
  assert.equal(await st('POST', '/api/records/FND', row(3, '2350041')), 403); assert.equal(await st('POST', '/api/records/FND', row(3, '')), 403); assert.equal(await st('PUT', `/api/item/${a}`, { won: '2350041' }), 403); assert.equal(await st('POST', '/api/records/FND', row(3, '2350040')), 200); assert.equal(await st('PUT', `/api/item/${a}`, { remarks: 'ok' }), 200);
  assert.equal(await st('POST', '/api/records/FND/bulk', { rows: [] }), 403); assert.equal(await st('POST', '/api/records/FND/clear'), 403); assert.equal(await st('PUT', '/api/workorders/2350041', {}), 404);
  t.user.wons = []; assert.deepEqual(await list(), []); t.user.wons = null; assert.equal((await list()).length, 3);
});
test('the condition holds only digits', () => { assert.equal(projectSql({ wons: ["1' OR 1=1 --", '2350040'] } as any, 'r'), " AND r.won IN ('2350040')"); assert.equal(projectSql({ wons: null } as any), ''); assert.equal(projectSql({ wons: [] } as any), ' AND won IN (NULL)'); });
test('the page of a work order names every register that holds records of it', async () => {
  const t = testApp([['/api/stats', statRoutes]]);
  for (const [reg, won, del] of [['POR', '2220243', 0], ['POR', '2220243', 0], ['WQT', '2220243', 0], ['FND', '2220243', 1], ['FND', '2070033', 0]]) t.raw.prepare("INSERT INTO records (register, seq, data, won, deleted) VALUES (?,1,'{}',?,?)").run(reg, won, del);
  const r = await t.call('GET', '/api/stats/wo/2220243/registers'); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.deepEqual(r.body.map((x: any) => [x.register, x.n]), [['POR', 2], ['WQT', 1]]);
  t.user.permissions = without('welding'); assert.deepEqual((await t.call('GET', '/api/stats/wo/2220243/registers')).body.map((x: any) => x.register), ['POR']);
});
