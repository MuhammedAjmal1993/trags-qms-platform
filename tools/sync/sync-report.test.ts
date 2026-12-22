import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testDb } from '../testkit/d1';
import { sha256 } from '../../worker/lib';
import { syncReportRoutes, registerStates } from '../../worker/routes/syncreport';

const KEY = 'k'.repeat(40);
const line = { file: '21_Inspection Log Register.xlsx', code: 'NFI', at: '2026-12-22T10:00:00.000Z', result: 'no changes', newest: '2026-09-28', rows: 242, leftOut: 0, monthly: false, fileTime: '2026-09-29T07:00:00.000Z', copy: 'ok' };

test('the line of each register is stored; anything unexpected is dropped', async () => {
  const t = testDb();
  t.raw.prepare("INSERT INTO settings (key, value) VALUES ('sync_key_hash', ?)").run(await sha256(KEY));
  const r = await syncReportRoutes.request('/', { method: 'POST', headers: { 'x-sync-key': KEY, 'content-type': 'application/json' }, body: JSON.stringify({ startedAt: 'x', results: [], registers: [{ ...line, extra: 'no' }, { ...line, newest: 'soon', copy: 'odd', rows: 'many', leftOut: 'x' }] }) }, { DB: t.DB } as any);
  assert.equal(r.status, 200);
  const saved = JSON.parse((t.raw.prepare("SELECT value FROM settings WHERE key = 'sync_report'").get() as any).value);
  assert.deepEqual(saved.registers, [line, { ...line, newest: null, copy: 'ok', rows: null, leftOut: null }]);
});

const at = (o: object) => registerStates([{ ...line, ...o } as any], '2026-12-22')[0];
test('state words of a register', () => {
  assert.deepEqual([at({}).state, at({}).note], ['Old', 'No new entries since 28-Sep-2026']);
  assert.equal(at({ newest: '2026-11-30' }).state, 'Up to date');
  assert.equal(at({ newest: '2026-11-21' }).state, 'Old');                 // 31 days, daily register
  assert.equal(at({ newest: '2026-11-08', monthly: true }).state, 'Up to date'); // 44 days, monthly register
  assert.equal(at({ newest: null, code: 'KPR' }).state, 'Up to date');     // a register without an entry date
  assert.deepEqual([at({ copy: 'kept' }).state, at({ copy: 'kept' }).note], ['Newer copy on the PC', 'The file on this PC is newer than the server copy. Save it on the server.']);
  assert.equal(at({ copy: 'failed' }).state, 'Failed');
  assert.equal(at({ result: 'failed' }).state, 'Failed');
  assert.equal(at({ result: 'held' }).state, 'Held');
  assert.equal(at({ result: 'never', at: null }).state, 'Not uploaded yet');
});
