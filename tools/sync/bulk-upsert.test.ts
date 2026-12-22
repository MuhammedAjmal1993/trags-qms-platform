// The website side of the sync: rows are matched by key without reading the whole register.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testDb } from '../testkit/d1';
import { REGISTERS } from '../../shared/registers';
import { bulkUpsert } from '../../worker/routes/records';

const cfg = REGISTERS.find((r) => r.code === 'NFI')!;
const user = { id: null, name: 'test' };
async function site(rows: Record<string, unknown>[]) {
  const t = testDb(); const env: any = { DB: t.DB };
  if (rows.length) await bulkUpsert(env, cfg, rows, 'upsert', user, null);
  const stored = () => (t.raw.prepare("SELECT data FROM records WHERE register='NFI' AND deleted=0 ORDER BY seq, id").all() as any[]).map((r) => JSON.parse(r.data));
  return { t, env, stored };
}

test('an existing row is updated, a new one added, an equal one left alone', async () => {
  const { env, stored } = await site([{ nfi_no: 'N-1', status: 'Open' }, { nfi_no: 'N-2', status: 'Open' }]);
  const r = await bulkUpsert(env, cfg, [{ nfi_no: 'N-1', status: 'Closed' }, { nfi_no: 'N-2', status: 'Open' }, { nfi_no: 'N-3', status: 'Open' }], 'upsert', user, null);
  assert.deepEqual(r, { inserted: 1, updated: 1, unchanged: 1, total: 3 });
  assert.deepEqual(stored().map((d) => [d.nfi_no, d.status]), [['N-1', 'Closed'], ['N-2', 'Open'], ['N-3', 'Open']]);
});
test('the second row with a key matches the second stored record with that key', async () => {
  const { env, stored } = await site([{ nfi_no: 'N-1', location: 'A' }, { nfi_no: 'N-1', location: 'B' }]);
  const r = await bulkUpsert(env, cfg, [{ nfi_no: 'N-1', location: 'A' }, { nfi_no: 'N-1', location: 'C' }], 'upsert', user, null);
  assert.deepEqual(r, { inserted: 0, updated: 1, unchanged: 1, total: 2 });
  assert.deepEqual(stored().map((d) => d.location), ['A', 'C']);
});
test('a deleted record is not matched', async () => {
  const { t, env } = await site([{ nfi_no: 'N-1', location: 'A' }]);
  t.raw.exec('UPDATE records SET deleted = 1');
  assert.equal((await bulkUpsert(env, cfg, [{ nfi_no: 'N-1', location: 'A' }], 'upsert', user, null)).inserted, 1);
});
test('matching works for a full batch of 200 rows', async () => {
  const rows = Array.from({ length: 200 }, (_, i) => ({ nfi_no: `N-${i}`, status: 'Open' }));
  const { env } = await site(rows);
  assert.deepEqual(await bulkUpsert(env, cfg, rows, 'upsert', user, null, undefined, 'key', true), { inserted: 0, updated: 0, unchanged: 200, total: 200 });
});
test('stored rows are found through the key index, not by reading the register', async () => {
  const { t, env } = await site([{ nfi_no: 'N-1', status: 'Open' }]);
  t.log.length = 0;
  await bulkUpsert(env, cfg, [{ nfi_no: 'N-1', status: 'Closed' }], 'upsert', user, null, undefined, 'key', true);
  const reads = t.log.filter((q) => /FROM records/.test(q.sql) && !/MAX\(seq\)/.test(q.sql));
  assert.ok(reads.length > 0);
  for (const q of reads) assert.ok(t.plan(q).every((d) => /ix_records_key \(register=\? AND row_key=\?\)|INTEGER PRIMARY KEY/.test(d)), `${q.sql}: ${t.plan(q)}`);
});

// ---- Audit Plan: matched by its UID, because a planned audit has no report number yet ----
const AUD = REGISTERS.find((r) => r.code === 'AUD')!;
async function plan(rows: Record<string, unknown>[]) {
  const t = testDb(); const env: any = { DB: t.DB };
  await bulkUpsert(env, AUD, rows, 'append', user, null);
  const send = (r: Record<string, unknown>[]) => bulkUpsert(env, AUD, r, 'upsert', user, null, undefined, 'uid-first');
  const stored = () => (t.raw.prepare("SELECT uid, report_no, plan_date FROM records WHERE register='AUD' AND deleted=0 ORDER BY seq, id").all() as any[]).map((r) => [r.uid, r.report_no, r.plan_date]);
  return { send, stored };
}
test('a planned audit without a report number is updated, also when it gets its number', async () => {
  const { send, stored } = await plan([{ uid: '002-01-26', plan_date: '2026-11-15' }]);
  assert.equal((await send([{ uid: '002-01-26', plan_date: '2026-12-30' }])).updated, 1);
  assert.equal((await send([{ uid: '002-01-26', plan_date: '2026-12-30', report_no: 'IAR-16-26' }])).updated, 1);
  assert.deepEqual(stored(), [['002-01-26', 'IAR-16-26', '2026-12-30']]);
});
test('an audit that the website added from a finding (no UID) is found by its report number', async () => {
  const { send, stored } = await plan([{ report_no: 'EAR-36-26', plan_date: '2026-11-16' }]);
  assert.equal((await send([{ uid: '140-01-26', report_no: 'EAR-36-26', plan_date: '2026-11-16' }])).updated, 1);
  assert.deepEqual(stored(), [['140-01-26', 'EAR-36-26', '2026-11-16']]);
});
test('two audits with the same report number but different UIDs stay two audits', async () => {
  const { send, stored } = await plan([{ uid: '041-01-26', report_no: 'SURV-26-01', plan_date: '2026-01-25' }]);
  assert.deepEqual(await send([{ uid: '041-01-26', report_no: 'SURV-26-01', plan_date: '2026-01-25' }, { uid: '063-01-26', report_no: 'SURV-26-01', plan_date: '2026-04-11' }]), { inserted: 1, updated: 0, unchanged: 1, total: 2 });
  assert.equal(stored().length, 2);
});
