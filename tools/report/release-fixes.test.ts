import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Hono } from 'hono';
import { testDb } from '../testkit/d1';
import { HttpError } from '../../worker/lib';
import { changesData } from '../../worker/cache';
import { docRoutes } from '../../worker/routes/docs';
import { syncRoutes } from '../../worker/routes/sync';

test('a saved form or format status does not make the dashboards count everything again; a record does', () => {
  assert.equal(changesData('POST', '/api/formats/records', 200), false); assert.equal(changesData('PUT', '/api/formats/status', 200), false);
  for (const p of ['/api/records/FND', '/api/monthly/2026-11/text', '/api/sync/FND/bulk', '/api/formatsx']) assert.equal(changesData('POST', p, 200), true, p);
  assert.equal(changesData('GET', '/api/records/FND', 200), false); assert.equal(changesData('POST', '/api/records/FND', 400), false);
  assert.equal(changesData('POST', '/api/auth/login', 200), false); assert.equal(changesData('POST', '/api/public/assistant', 200), false);
});
test('a user who may only see reports can open the uploaded report design, and no other template', async () => {
  const t = testDb(); t.raw.exec("INSERT INTO templates (code, label, kind, filename, r2_key) VALUES ('MONTHLY', 'Report', 'pptx', 'a.pptx', 'templates/MONTHLY/a.pptx')");
  const app = new Hono<any>(); app.use('*', async (c, next) => { c.set('user', { id: 1, name: 'T', permissions: { reports: ['view'] } } as any); await next(); });
  app.onError((e, c) => c.json({ error: e.message }, (e instanceof HttpError ? e.status : 500) as any)); app.route('/', docRoutes);
  const get = async (k: string) => (await app.request('/files?key=' + encodeURIComponent(k), {}, { DB: t.DB } as any)).status;
  assert.equal(await get('templates/OTHER/b.xlsx'), 403); assert.notEqual(await get('templates/MONTHLY/a.pptx'), 403);
});
test('the website tells the sync program how it matched the rows', async () => {
  const t = testDb(), key = 'k'.repeat(40), h = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))).toString('base64');
  t.raw.prepare("INSERT INTO settings (key, value) VALUES ('sync_key_hash', ?)").run(h);
  const app = new Hono<any>(); app.onError((e, c) => c.json({ error: e.message }, (e instanceof HttpError ? e.status : 500) as any)); app.route('/', syncRoutes);
  const r: any = await (await app.request('/AUD/bulk', { method: 'POST', headers: { 'x-sync-key': key, 'content-type': 'application/json' }, body: JSON.stringify({ rows: [{ uid: '1-01-26' }], matchBy: 'uid-first', dry: true }) }, { DB: t.DB } as any)).json();
  assert.equal(r.matchBy, 'uid-first', JSON.stringify(r));
});
