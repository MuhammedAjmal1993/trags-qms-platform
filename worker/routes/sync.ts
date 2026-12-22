// Register auto-sync from the QA/QC PC (tools/sync). Authenticated by a sync key, not a user session:
// header "x-sync-key". Only the SHA-256 hash of the key is stored (settings.sync_key_hash); an admin creates
// or revokes it in Admin → Settings. The key can only update-or-insert register rows through the same
// bulkUpsert the Upload Center uses: it never deletes, clears or closes records, and every change is
// written to record history as "Register sync (PC)".
import { Hono } from 'hono';
import { type AppEnv, type SessionUser, HttpError, getConfig, getConfigs, sha256 } from '../lib';
import { bulkUpsert } from './records';
import { runSyncRules } from '../core';

export const syncRoutes = new Hono<AppEnv>();

const SYNC_USER = { id: null as unknown as number, name: 'Register sync (PC)', email: 'sync', title: null, site: null, role: 'sync', role_id: 0, permissions: {}, must_change_pw: 0 } satisfies SessionUser;

// Constant-time comparison of two equal-length strings.
function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

syncRoutes.use('*', async (c, next) => {
  const key = c.req.header('x-sync-key') || '';
  const row = await c.env.DB.prepare("SELECT value FROM settings WHERE key = 'sync_key_hash'").first<{ value: string }>();
  if (!row?.value) throw new HttpError(403, 'Register sync is switched off. Create a sync key in Admin → Settings.');
  if (key.length < 32 || !same(await sha256(key), row.value)) throw new HttpError(401, 'Invalid sync key.');
  c.set('user', SYNC_USER);
  await next();
});

const audit = (c: any, action: string, entity: string, detail: unknown) =>
  c.env.DB.prepare('INSERT INTO audit_log (user_id, user_name, action, entity, entity_id, detail, ip) VALUES (NULL,?,?,?,NULL,?,?)')
    .bind(SYNC_USER.name, action, entity, JSON.stringify(detail).slice(0, 4000), c.req.header('cf-connecting-ip') ?? null).run();

// Register definitions (columns, labels, aliases) so the PC script maps Excel headers exactly like the website.
syncRoutes.get('/config', async (c) => c.json([...(await getConfigs(c.env)).values()]));

// Update-or-insert up to 200 rows of one register. dry: true only counts new / updated / unchanged rows.
syncRoutes.post('/:code/bulk', async (c) => {
  const code = c.req.param('code');
  const cfg = await getConfig(c.env, code);
  const body = await c.req.json<{ rows: Record<string, unknown>[]; file?: string; dry?: boolean; matchBy?: string }>();
  const rows = Array.isArray(body.rows) ? body.rows.slice(0, 200) : [];
  const matchBy = body.matchBy === 'uid-first' ? 'uid-first' : 'key';
  const res = await bulkUpsert(c.env, cfg, rows, 'upsert', SYNC_USER, null, undefined, matchBy, !!body.dry);
  if (!body.dry) await audit(c, 'sync.bulk', code, { file: body.file, ...res });
  return c.json({ ...res, matchBy }); // the program stops when the rows were not matched the way it asked for
});

// Finish a register: recompute Audit Plan finding counts (same as the Upload Center), and record the run.
syncRoutes.post('/:code/done', async (c) => {
  const code = c.req.param('code');
  await getConfig(c.env, code);
  const body = await c.req.json<{ file?: string; totals?: Record<string, number>; after?: number }>().catch(() => ({} as any));
  if (code === 'FND' || code === 'AUD') {
    // The free plan allows ~50 database calls per request, so the recount runs in slices: the PC script
    // repeats this call with "after" = the last id returned until "next" is null.
    const ids = await c.env.DB.prepare("SELECT id FROM records WHERE register = 'FND' AND deleted = 0 AND report_no IS NOT NULL AND id > ? ORDER BY id LIMIT 8").bind(Number(body.after) || 0).all<{ id: number }>();
    for (const r of ids.results) await runSyncRules(c.env, 'FND', r.id, { user: SYNC_USER, source: 'sync' });
    if (ids.results.length === 8) return c.json({ ok: true, next: ids.results[7].id });
  }
  const last = { at: new Date().toISOString(), register: code, file: body.file, ...(body.totals || {}) };
  await c.env.DB.prepare("INSERT INTO settings (key, value) VALUES ('sync_last', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify(last)).run();
  await audit(c, 'sync.done', code, last);
  return c.json({ ok: true });
});
