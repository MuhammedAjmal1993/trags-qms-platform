import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Hono } from 'hono';
import { testDb } from '../testkit/d1';
import { HttpError } from '../../worker/lib';
import { formatRoutes } from '../../worker/routes/formats';

const ALL = { documents: ['view', 'create', 'edit', 'delete', 'approve'] };
const INDEX = { date: '2026-12-22', formats: [{ id: 'F21', no: '21', title: 'NCR', rev: 9, form: 1, kind: 'Excel', ext: 'xlsx' }, { id: 'F1.1', no: '1.1', title: 'LPO', rev: 3, form: 0, kind: 'PDF', ext: 'pdf' }] };
const FILES: Record<string, string> = { 'index.json': JSON.stringify(INDEX), 'F21.json': '{"id":"F21"}', 'F21.bin': 'PK', 'm-abc123.bin': 'x', 'l-0f.bin': '\x89PNG' };
function setup(permissions: Record<string, string[]> = ALL, user = { id: 1, name: 'Tester' }) {
  const t = testDb(), asked: string[] = [];
  const env: any = { DB: t.DB, ASSETS: { fetch: async (r: Request) => { const n = decodeURIComponent(new URL(r.url).pathname.replace('/import/formats/', '')); asked.push(n); return FILES[n] ? new Response(FILES[n]) : new Response('<html>', { headers: { 'content-type': 'text/html' } }); } } };
  const app = new Hono<any>();
  app.use('*', async (c, next) => { c.set('user', { ...user, email: '', role: 'x', permissions } as any); await next(); });
  app.onError((e, c) => c.json({ error: e.message }, (e instanceof HttpError ? e.status : 500) as any));
  app.route('/api/formats', formatRoutes);
  const call = async (method: string, path: string, body?: unknown) => { const r = await app.request(`/api/formats${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }) }, env); const x = await r.text(); let j: any = x; try { j = JSON.parse(x); } catch { /* a file */ } return { status: r.status, body: j, type: r.headers.get('content-type') }; };
  return { ...t, call, asked };
}
const rec = (o = {}) => ({ format_id: 'F21', revision: 9, name: 'NCR-1', won: '2410001', data: { ncr_no: 'NCR-1' }, ...o });

test('the list, the screen form, the file and its pictures are read from the stored pack', async () => {
  const t = setup();
  assert.equal((await t.call('GET', '/index')).body.formats.length, 2);
  assert.equal((await t.call('GET', '/F21/form')).body.id, 'F21'); assert.equal((await t.call('GET', '/F21/file')).body, 'PK');
  assert.equal((await t.call('GET', '/media/m-abc123')).status, 200); assert.equal((await t.call('GET', '/media/l-0f')).type, 'image/png');
});
test('only names of formats and pictures are looked up', async () => {
  const t = setup();
  for (const p of ['/..%2F..%2Fmanifest/form', '/index/file', '/media/c0001', '/media/m-..%2Fx', '/F999/form']) assert.equal((await t.call('GET', p)).status, 404, p);
  assert.ok(t.asked.every((n) => /^(F[\w.\-]+\.(json|bin)|[ml]-\w+\.bin|index\.json)$/.test(n)), t.asked.join());
});
test('a format is a draft until a person with the approve right approves its revision', async () => {
  const t = setup();
  assert.deepEqual((await t.call('GET', '/state')).body.status, {});
  assert.equal((await t.call('PUT', '/status', { ids: ['F21', 'F1.1'], status: 'APPROVED' })).status, 200);
  const s = (await t.call('GET', '/state')).body.status; assert.equal(s.F21.status, 'APPROVED'); assert.equal(s.F21.rev, 9); assert.equal(s.F21.by, 'Tester'); assert.equal(s['F1.1'].rev, 3);
  await t.call('PUT', '/status', { ids: ['F21'], status: 'WITHDRAWN' }); assert.equal((await t.call('GET', '/state')).body.status.F21.status, 'WITHDRAWN');
  assert.equal((await t.call('PUT', '/status', { ids: ['F21'], status: 'SIGNED' })).status, 400); assert.equal((await t.call('PUT', '/status', { ids: ['F999'], status: 'APPROVED' })).status, 404);
  assert.equal((await setup({ documents: ['view', 'edit'] }).call('PUT', '/status', { ids: ['F21'], status: 'APPROVED' })).status, 403);
});
test('a filled form is saved, opened, changed and listed', async () => {
  const t = setup(); const a = await t.call('POST', '/records', rec()); assert.equal(a.status, 200, a.body.error);
  const one = (await t.call('GET', `/records/${a.body.id}`)).body; assert.deepEqual([one.format_id, one.revision, one.name, one.won, one.data.ncr_no, one.created_by], ['F21', 9, 'NCR-1', '2410001', 'NCR-1', 'Tester']);
  const b = await t.call('PUT', `/records/${a.body.id}`, { ...rec({ name: 'NCR-2', data: { ncr_no: 'NCR-2' } }), version: one.version }); assert.equal(b.status, 200, b.body.error); assert.equal(b.body.version, one.version + 1);
  const l = (await t.call('GET', '/records?format=F21')).body; assert.equal(l.length, 1); assert.equal(l[0].name, 'NCR-2'); assert.ok(!('data' in l[0])); assert.equal((await t.call('GET', '/state')).body.records.F21, 1);
  assert.equal((await t.call('GET', '/records?q=2410001')).body.length, 1); assert.equal((await t.call('GET', '/records?q=100%25')).body.length, 0);
});
test('two people cannot overwrite each other', async () => {
  const t = setup(); const { id } = (await t.call('POST', '/records', rec())).body;
  await t.call('PUT', `/records/${id}`, { ...rec({ name: 'first' }), version: 1 });
  const r = await t.call('PUT', `/records/${id}`, { ...rec({ name: 'second' }), version: 1 }); assert.equal(r.status, 409); assert.match(r.body.error, /changed/);
  assert.equal((await t.call('GET', `/records/${id}`)).body.name, 'first');
});
test('a record keeps the format and revision it was made with', async () => {
  const t = setup(); const { id } = (await t.call('POST', '/records', rec())).body;
  await t.call('PUT', `/records/${id}`, { ...rec({ format_id: 'F1.1', revision: 1 }), version: 1 });
  const r = (await t.call('GET', `/records/${id}`)).body; assert.deepEqual([r.format_id, r.revision], ['F21', 9]);
});
test('wrong or oversized content is refused, and a deleted form leaves the lists', async () => {
  const t = setup();
  for (const b of [rec({ format_id: 'F999' }), rec({ data: [1] }), rec({ data: 'x' }), rec({ data: { a: { b: 1 } } }), rec({ format_id: 'F1.1' })]) assert.ok((await t.call('POST', '/records', b)).status >= 400, JSON.stringify(b).slice(0, 80));
  assert.equal((await t.call('POST', '/records', rec({ data: { a: 'x'.repeat(600_000) } }))).status, 413);
  const { id } = (await t.call('POST', '/records', rec())).body; assert.equal((await t.call('DELETE', `/records/${id}`)).status, 200);
  assert.equal((await t.call('GET', '/records')).body.length, 0); assert.equal((await t.call('GET', `/records/${id}`)).status, 404);
  assert.equal((t.raw.prepare('SELECT COUNT(*) n FROM format_records').get() as any).n, 1, 'kept in the database');
});
test('rights: view only reads', async () => {
  const t = setup({ documents: ['view'] });
  assert.equal((await t.call('GET', '/index')).status, 200); assert.equal((await t.call('POST', '/records', rec())).status, 403); assert.equal((await t.call('DELETE', '/records/1')).status, 403);
  const n = setup({}); for (const p of ['/index', '/state', '/F21/form', '/F21/file', '/media/m-abc123', '/records', '/records/1']) assert.equal((await n.call('GET', p)).status, 403, p);
});
