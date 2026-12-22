import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Hono } from 'hono';
import { testDb } from '../testkit/d1';
import { metered, readUsage } from '../../worker/usage';
import { syncAdminRoutes } from '../../worker/routes/syncreport';

/** The test database does not report rows read, so each call says 10 read and 2 written. */
function counting(t: ReturnType<typeof testDb>) {
  const add = (r: any) => ({ ...r, meta: { ...r.meta, rows_read: 10, rows_written: 2 } }); let raw = 0;
  const wrap = (s: any): any => ({ _s: s, bind: (...a: any[]) => wrap(s.bind(...a)), all: async () => { raw++; return add(await s.all()); }, run: async () => { raw++; return add(await s.run()); }, first: async (c?: string) => { raw++; return s.first(c); } });
  return { DB: { prepare: (q: string) => wrap(t.DB.prepare(q)), batch: async (l: any[]) => { raw += l.length; return (await t.DB.batch(l.map((x) => x._s))).map(add); } } as any, calls: () => raw };
}
const T0 = new Date('2026-12-22T10:00:00Z'), later = (min: number) => new Date(T0.getTime() + min * 60000);

test('answers are the same through the counter', async () => {
  const c = counting(testDb()), m = metered({ DB: c.DB } as any);
  await m.env.DB.prepare("INSERT INTO settings (key,value) VALUES (?,?)").bind('a', '1').run();
  assert.equal(await m.env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind('a').first('value'), '1');
  assert.deepEqual(await m.env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind('a').first(), { value: '1' }); assert.equal(await m.env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind('none').first(), null); assert.equal(await m.env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind('none').first('value'), null);
  const r = await m.env.DB.batch([m.env.DB.prepare('SELECT 1 AS x'), m.env.DB.prepare('SELECT 2 AS x').bind()]); assert.deepEqual(r.map((x: any) => x.results[0].x), [1, 2]);
  await m.save(new Date('2026-12-01T00:00:00Z')); // the counter is shared; start the next test at zero
});
test('rows are added up per day and saved at most once a minute', async () => {
  const c = counting(testDb()), env = { DB: c.DB } as any; let calls: number;
  const work = async (n: number, at: Date) => { const m = metered(env); for (let i = 0; i < n; i++) await m.env.DB.prepare('SELECT 1 AS x').all(); await m.save(at); };
  await work(100, T0); assert.deepEqual(await readUsage(env, T0), { day: '2026-12-22', read: 1000, written: 0 + 200 });
  calls = c.calls(); await work(100, new Date(T0.getTime() + 20000)); assert.equal(c.calls() - calls, 100, 'nothing saved after 20 seconds');
  await work(1, later(2)); assert.equal((await readUsage(env, later(2))).read, 2010);
  await work(100, new Date('2026-12-23T00:01:00Z')); assert.deepEqual(await readUsage(env, new Date('2026-12-23T00:01:00Z')), { day: '2026-12-23', read: 1000, written: 200 }); assert.equal((await readUsage(env, T0)).read, 0, 'yesterday is not shown as today');
});
test('a heavy request is saved at once, also just after a save', async () => {
  const c = counting(testDb()), env = { DB: c.DB } as any, day = new Date('2026-12-28T08:00:00Z');
  const a = metered(env); await a.save(new Date('2026-12-27T00:00:00Z')); a.add(600, 0); await a.save(day);
  const b = metered(env); b.add(40000, 0); await b.save(new Date(day.getTime() + 5000)); assert.equal((await readUsage(env, day)).read, 40600);
});
test('a failed save never breaks a request', async () => {
  const m = metered({ DB: { prepare: () => { throw new Error('limit'); } } } as any); m.add(1e6, 0); await m.save(later(600));
});
async function admin(t: ReturnType<typeof testDb>, path: string) { const a = new Hono<any>(); a.use('*', async (c, next) => { c.set('user', { name: 'A', permissions: { admin: ['view', 'edit'] } } as any); await next(); }); a.route('/', syncAdminRoutes); return (await (await a.request(path, {}, { DB: t.DB } as any)).json()) as any; }
const line = (o = {}) => ({ file: 'f.xlsx', code: 'NFI', at: '2026-12-22T10:00:00Z', result: 'ok', newest: new Date().toISOString().slice(0, 10), rows: 1, leftOut: 0, monthly: false, fileTime: null, copy: 'ok', ...o });
const setup = (o: { registers?: object[]; results?: object[]; read?: number; hoursAgo?: number }) => { const t = testDb(), put = (k: string, v: string) => t.raw.prepare('INSERT OR REPLACE INTO settings (key,value) VALUES (?,?)').run(k, v); put('sync_key_hash', 'x'); put('sync_report', JSON.stringify({ startedAt: '', finishedAt: new Date(Date.now() - (o.hoursAgo ?? 1) * 3600000).toISOString(), results: o.results ?? [], registers: o.registers ?? [line()] })); if (o.read) put('db_reads', `${new Date().toISOString().slice(0, 10)} ${o.read}`); return t; };
test('the home page warns only about what needs action', async () => {
  const w = async (o: Parameters<typeof setup>[0]) => (await admin(setup(o), '/sync-warning')).warnings as string[];
  assert.deepEqual(await w({}), []); assert.deepEqual(await w({ registers: [line({ newest: '2026-01-01' })] }), [], 'an old register is not an alarm');
  assert.match((await w({ registers: [line({ result: 'failed' })] }))[0], /^NFI|Inspection Log/); assert.match((await w({ registers: [line({ copy: 'kept' })] }))[0], /newer/i); assert.match((await w({ hoursAgo: 30 }))[0], /26 hours/); assert.match((await w({ read: 3000001 }))[0], /3,000,001/); assert.deepEqual(await w({ read: 2999999 }), []);
});
test('registers that are not in the sync are listed, and names are shown', async () => {
  const s = await admin(setup({}), '/sync-status'); assert.ok(s.registers[0].name.includes('Inspection Log')); assert.ok(s.outside.some((x: any) => x.code === 'EVT')); assert.ok(!s.outside.some((x: any) => x.code === 'NFI')); assert.equal(s.usage.limit, 5000000);
});
