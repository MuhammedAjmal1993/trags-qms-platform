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
