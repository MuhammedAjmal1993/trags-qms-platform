// The routes of the worker with a chosen test user, over the test database.
import { Hono } from 'hono';
import { testDb } from './d1';
import { bulkUpsert } from '../../worker/routes/records';
import { getConfig, HttpError } from '../../worker/lib';
import { bumpVersion, changesData } from '../../worker/cache';
import { ACTIONS, MODULES } from '../../shared/registers';

export const FULL: Record<string, string[]> = Object.fromEntries(MODULES.map((m) => [m, [...ACTIONS]]));
export const without = (...m: string[]) => Object.fromEntries(Object.entries(FULL).filter(([k]) => !m.includes(k)));

export function testApp(routes: [string, Hono<any>][]) {
  const t = testDb(), env: any = { DB: t.DB, APP_NAME: 'test' };
  const user = { id: 1, name: 'Tester', email: '', title: null, site: null, role: 'x', role_id: 1, must_change_pw: 0, permissions: FULL, wons: null as string[] | null };
  const app = new Hono<any>();
  app.use('*', async (c, next) => { c.set('user', { ...user }); await next(); if (changesData(c.req.method, c.req.path, c.res.status)) await bumpVersion(c.env); });
  app.onError((e, c) => c.json({ error: e.message }, (e instanceof HttpError ? e.status : 500) as any));
  for (const [p, r] of routes) app.route(p, r);
  const call = async (method: string, path: string, body?: unknown) => {
    const r = await app.request(path, { method, ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }) }, env);
    return { status: r.status, body: (await r.json()) as any };
  };
  /** Adds rows as the register import does; returns the ids in the order of the rows. */
  const add = async (code: string, rows: Record<string, unknown>[]): Promise<number[]> => {
    const max = Number((t.raw.prepare('SELECT COALESCE(MAX(id),0) AS m FROM records').get() as any).m);
    await bulkUpsert(env, await getConfig(env, code), rows, 'append', null, null); await bumpVersion(env);
    return (t.raw.prepare('SELECT id FROM records WHERE id > ? ORDER BY id').all(max) as any[]).map((r) => r.id);
  };
  return { ...t, env, user, call, add };
}
