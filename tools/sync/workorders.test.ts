import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testDb } from '../testkit/d1';
import { workOrders } from '../../worker/workorders';

const OPEN = "NOT (LOWER(COALESCE(r.status,'')) IN ('closed','cancelled') OR (r.plan_date IS NOT NULL AND r.plan_date < strftime('%Y','now') || '-01-01'))";
const OLD = `SELECT w.*,
  (SELECT COUNT(*) FROM records r WHERE r.won=w.won AND r.deleted=0) AS linked,
  (SELECT COUNT(*) FROM records r WHERE r.won=w.won AND r.deleted=0 AND r.register='FND' AND ${OPEN}) AS open_findings,
  (SELECT COUNT(*) FROM records r WHERE r.won=w.won AND r.deleted=0 AND r.register='FND' AND UPPER(r.finding_type)='NCR' AND ${OPEN}) AS open_ncr,
  (SELECT MAX(COALESCE(r.actual_date, r.plan_date)) FROM records r WHERE r.won=w.won AND r.deleted=0) AS last_activity
  FROM work_orders w ORDER BY last_activity DESC NULLS LAST, w.won`;

test('the work order list gives the same answer in one pass over the records', async () => {
  const t = testDb(), y = new Date().getUTCFullYear();
  for (const w of ['2000001', '2000002', '2000003', '2000004']) t.raw.prepare('INSERT INTO work_orders (won) VALUES (?)').run(w);
  const add = t.raw.prepare("INSERT INTO records (register, seq, data, won, status, finding_type, plan_date, actual_date, deleted) VALUES (?,?,'{}',?,?,?,?,?,?)"); let n = 0;
  const rows: [string, string | null, string | null, string | null, string | null, string | null, number][] = [
    ['FND', '2000001', 'Open', 'NCR', `${y}-03-01`, null, 0], ['FND', '2000001', 'open', 'ncr', null, null, 0], ['FND', '2000001', 'Closed', 'NCR', `${y}-03-01`, null, 0], ['FND', '2000001', null, 'OBS', `${y}-04-01`, null, 0],
    ['FND', '2000001', 'Open', 'OBS', `${y - 1}-12-31`, null, 0], ['FND', '2000001', 'Open', 'NCR', `${y}-05-01`, null, 1], ['AUD', '2000001', 'Open', null, `${y}-02-01`, `${y}-06-09`, 0],
    ['RFI', '2000002', null, null, null, null, 0], ['FND', '2000003', 'Open', 'NCR', `${y}-01-05`, null, 1], ['FND', null, 'Open', 'NCR', `${y}-01-05`, null, 0], ['FND', '9999999', 'Open', 'NCR', `${y}-01-05`, null, 0]];
  for (const r of rows) add.run(r[0], ++n, ...r.slice(1) as any);
  const { workorders: now, unregistered } = await workOrders({ DB: t.DB } as any); assert.deepEqual(unregistered, [{ won: '9999999', linked: 1 }]); assert.deepEqual(now.map((x) => ({ ...x })), (t.raw.prepare(OLD).all() as any[]).map((x) => ({ ...x })));
  assert.deepEqual(now.map((x) => [x.won, x.linked, x.open_findings, x.open_ncr]), [['2000001', 6, 3, 2], ['2000002', 1, 0, 0], ['2000003', 0, 0, 0], ['2000004', 0, 0, 0]]);
  assert.equal(t.log.filter((x) => /FROM records/.test(x.sql)).length, 3, 'each part of the records is read once');
});
