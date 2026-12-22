import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testDb } from '../testkit/d1';
import { bumpVersion, cached, registersOf } from '../../worker/cache';

const R = (w: string) => `SELECT COUNT(*) AS n FROM records WHERE ${w}`;
test('the registers a query depends on are read from the query; in doubt it depends on everything', () => {
  assert.deepEqual(registersOf(R("register='FND' AND deleted=0 AND (status='a' OR status='b')")), ['FND']);
  assert.deepEqual(registersOf(R("deleted=0 AND register IN ('EVT','MRM')")), ['EVT', 'MRM']);
  assert.deepEqual(registersOf("SELECT * FROM records a WHERE a.register = 'AUD' AND EXISTS (SELECT 1 FROM records f WHERE f.register='FND')"), ['AUD', 'FND']);
  for (const s of [R('deleted=0'), R("register='FND' OR won='1'"), R("won='1' OR register='FND'"), R("register NOT IN ('RFI')"), R("NOT register='RFI'"), R('register = ?'), "SELECT SUM(CASE WHEN won='1' AND register='FND' THEN 1 ELSE 0 END) FROM records WHERE deleted=0", "SELECT 1 FROM records r JOIN work_orders w ON w.won=r.won WHERE r.register='FND'",
    "SELECT 1 FROM records r, settings s WHERE r.register='FND'", "SELECT 1 FROM records a JOIN records b ON a.won=b.won WHERE a.register='FND'", "SELECT value FROM settings WHERE key='x'"]) assert.equal(registersOf(s), null, s);
});
function setup() {
  const t = testDb(), env: any = { DB: t.DB }; let id = 0;
  const add = (reg: string) => t.raw.prepare("INSERT INTO records (register, seq, data) VALUES (?, ?, '{}')").run(reg, ++id);
  const page = async () => { t.log.length = 0; const r = await cached(env, 'home', async (e) => JSON.stringify([...(await e.DB.batch([e.DB.prepare(R("register='FND' AND deleted=0")), e.DB.prepare(R("register='RFI' AND deleted=0"))])).map((x: any) => x.results[0].n), (await e.DB.prepare('SELECT COUNT(*) AS n FROM records WHERE deleted = ?').bind(0).first<any>()).n]), { parts: true }); return { v: await r.json(), counted: t.log.filter((x) => /COUNT/.test(x.sql)).map((x) => /register='(\w+)'/.exec(x.sql)?.[1] ?? 'all') }; };
  // Like the website: every change of data raises the general version after the request.
  const change = async (f: () => void) => { f(); await bumpVersion(env); };
  return { ...t, env, add, page, change };
}
test('after a change only the register that changed is counted again, with right figures', async () => {
  const t = setup(); await t.change(() => { t.add('FND'); t.add('RFI'); t.add('RFI'); });
  assert.deepEqual(await t.page(), { v: [1, 2, 3], counted: ['FND', 'RFI', 'all'] });
  assert.deepEqual(await t.page(), { v: [1, 2, 3], counted: [] });
  await t.change(() => t.add('FND')); assert.deepEqual(await t.page(), { v: [2, 2, 4], counted: ['FND', 'all'] });
  await t.change(() => t.raw.exec("UPDATE records SET deleted=1 WHERE id=3")); assert.deepEqual(await t.page(), { v: [2, 1, 3], counted: ['RFI', 'all'] });
  await t.change(() => t.raw.exec("UPDATE records SET register='RFI' WHERE id=1")); assert.deepEqual(await t.page(), { v: [1, 2, 3], counted: ['FND', 'RFI', 'all'] });
  await t.change(() => t.raw.exec('DELETE FROM records WHERE id=1')); assert.deepEqual((await t.page()).v, [1, 1, 2]);
  await t.change(() => {}); assert.deepEqual(await t.page(), { v: [1, 1, 2], counted: ['all'] });
});
test('a list of one register stays stored while other registers change', async () => {
  const t = setup(); let built = 0; const list = async () => (await cached(t.env, 'list', async (e) => { built++; return JSON.stringify((await e.DB.prepare(R("register='AUD'")).first<any>()).n); }, { registers: ['AUD'] })).json();
  await t.change(() => t.add('AUD')); assert.equal(await list(), 1); await t.change(() => t.add('FND')); assert.equal(await list(), 1); assert.equal(built, 1);
  await t.change(() => t.add('AUD')); assert.equal(await list(), 2);
});
test('on a new day everything is counted again, because overdue depends on the date', async () => {
  const t = setup(), now = Date.now; await t.change(() => t.add('FND')); await t.page();
  try { Date.now = () => now() + 86_400_000; assert.deepEqual((await t.page()).counted, ['FND', 'RFI', 'all']); } finally { Date.now = now; }
});
