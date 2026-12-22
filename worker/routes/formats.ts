// Digital format library: the controlled Excel / Word / PDF formats, their screen forms, and the forms filled with them.
// The pack is built by tools/formats/build.py into public/import/formats (never served without a session). Files are only
// passed on here; the browser fills them, so a large format costs the worker nothing.
import { Hono } from 'hono';
import { type AppEnv, type Ctx, type Env, HttpError, requirePerm, logAudit } from '../lib';

export const formatRoutes = new Hono<AppEnv>();
const MAX = 500_000;
const STATUS = ['DRAFT', 'APPROVED', 'WITHDRAWN'];
interface Entry { id: string; title: string; rev: number; form: number }

async function asset(env: Env, name: string, type: string): Promise<Response> {
  const r = await env.ASSETS.fetch(new Request(`https://assets.local/import/formats/${name}`));
  if (!r.ok || /text\/html/.test(r.headers.get('content-type') || '')) throw new HttpError(404, 'This format is not stored.');
  return new Response(r.body, { headers: { 'content-type': type, 'cache-control': 'private, max-age=600' } });
}
const ID = /^F\d[\w.\-]{0,20}$/;
const idOf = (c: Ctx) => { const id = c.req.param('id') || ''; if (!ID.test(id) || id.includes('..')) throw new HttpError(404, 'This format is not stored.'); return id; };
const entries = async (env: Env) => new Map(((await (await asset(env, 'index.json', 'application/json')).json()) as { formats: Entry[] }).formats.map((f) => [f.id, f]));

formatRoutes.get('/index', async (c) => { requirePerm(c, 'documents', 'view'); return asset(c.env, 'index.json', 'application/json; charset=utf-8'); });
formatRoutes.get('/state', async (c) => {
  requirePerm(c, 'documents', 'view');
  const [s, r] = await c.env.DB.batch<any>([
    c.env.DB.prepare('SELECT format_id, rev, status, set_by, set_at FROM format_status'),
    c.env.DB.prepare('SELECT format_id, COUNT(*) AS n FROM format_records WHERE deleted = 0 GROUP BY format_id'),
  ]);
  return c.json({ status: Object.fromEntries(s.results.map((x) => [x.format_id, { rev: x.rev, status: x.status, by: x.set_by, at: x.set_at }])), records: Object.fromEntries(r.results.map((x) => [x.format_id, x.n])) });
});
/** Approval belongs to a revision: when a newer revision is stored, the format is a draft again. */
formatRoutes.put('/status', async (c) => {
  requirePerm(c, 'documents', 'approve');
  const b = await c.req.json<{ ids?: unknown; status?: string }>(), ids = Array.isArray(b.ids) ? b.ids.map(String) : [];
  if (!STATUS.includes(b.status || '')) throw new HttpError(400, 'Choose Draft, Approved or Withdrawn.');
  if (!ids.length || ids.length > 600) throw new HttpError(400, 'Choose at least one format.');
  const all = await entries(c.env), miss = ids.filter((i) => !all.has(i));
  if (miss.length) throw new HttpError(404, `Not in the list of formats: ${miss.slice(0, 5).join(', ')}`);
  const who = c.get('user').name;
  await c.env.DB.prepare("INSERT INTO format_status (format_id, rev, status, set_by, set_at) SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]'), ?2, ?3, datetime('now') FROM json_each(?1) WHERE true ON CONFLICT(format_id) DO UPDATE SET rev = excluded.rev, status = excluded.status, set_by = excluded.set_by, set_at = excluded.set_at")
    .bind(JSON.stringify(ids.map((i) => [i, all.get(i)!.rev])), b.status, who).run();
  await logAudit(c, 'status', 'formats', ids.length === 1 ? ids[0] : null, { status: b.status, formats: ids.map((i) => `${i} R${all.get(i)!.rev}`) });
  return c.json({ ok: true, count: ids.length });
});
formatRoutes.get('/media/:name', async (c) => {
  requirePerm(c, 'documents', 'view');
  const n = c.req.param('name'); if (!/^[ml]-[a-z0-9]{1,40}$/.test(n)) throw new HttpError(404, 'This picture is not stored.');
  return asset(c.env, `${n}.bin`, n[0] === 'l' ? 'image/png' : 'application/octet-stream');
});

// ---- filled forms ----
const clean = (v: unknown, n: number) => { const s = String(v ?? '').trim().slice(0, n); return s || null; };
async function body(c: Ctx) {
  const raw = await c.req.text(); if (raw.length > MAX) throw new HttpError(413, 'This form holds too much text to save.');
  let b: any; try { b = JSON.parse(raw); } catch { throw new HttpError(400, 'The form could not be read.'); }
  if (!b || typeof b.data !== 'object' || !b.data || Array.isArray(b.data) || Object.values(b.data).some((v) => v !== null && !['string', 'boolean', 'number'].includes(typeof v))) throw new HttpError(400, 'The form could not be read.');
  return { format_id: String(b.format_id ?? ''), name: clean(b.name, 120), won: clean(b.won, 40), source: clean(b.source, 40), data: JSON.stringify(b.data), version: Number(b.version) || 0 };
}
const COLS = 'id, format_id, revision, name, won, source, version, created_by, created_at, updated_by, updated_at';
formatRoutes.get('/records', async (c) => {
  requirePerm(c, 'documents', 'view');
  const f = c.req.query('format'), q = (c.req.query('q') || '').trim().slice(0, 80), where = ['deleted = 0'], args: string[] = [];
  if (f) { where.push('format_id = ?'); args.push(f); }
  if (q) { where.push("(name LIKE ? ESCAPE '\\' OR won LIKE ? ESCAPE '\\' OR format_id LIKE ? ESCAPE '\\')"); const l = `%${q.replace(/[\\%_]/g, '\\$&')}%`; args.push(l, l, l); }
  return c.json((await c.env.DB.prepare(`SELECT ${COLS} FROM format_records WHERE ${where.join(' AND ')} ORDER BY updated_at DESC, id DESC LIMIT 300`).bind(...args).all()).results);
});
const one = async (c: Ctx) => { const r = await c.env.DB.prepare(`SELECT ${COLS}, data FROM format_records WHERE id = ? AND deleted = 0`).bind(Number(c.req.param('rid')) || 0).first<any>(); if (!r) throw new HttpError(404, 'This saved form was not found.'); return r; };
formatRoutes.get('/records/:rid', async (c) => { requirePerm(c, 'documents', 'view'); const r = await one(c); return c.json({ ...r, data: JSON.parse(r.data) }); });
formatRoutes.post('/records', async (c) => {
  requirePerm(c, 'documents', 'create');
  const b = await body(c), f = (await entries(c.env)).get(b.format_id);
  if (!f?.form) throw new HttpError(404, 'This format has no screen form.');
  const who = c.get('user').name;
  const r = await c.env.DB.prepare('INSERT INTO format_records (format_id, revision, name, won, source, data, created_by, updated_by) VALUES (?,?,?,?,?,?,?,?) RETURNING id, version').bind(f.id, f.rev, b.name, b.won, b.source, b.data, who, who).first<any>();
  await logAudit(c, 'create', 'format_records', r.id, { format: `${f.id} R${f.rev}`, name: b.name });
  return c.json({ ...r, revision: f.rev });
});
formatRoutes.put('/records/:rid', async (c) => {
  requirePerm(c, 'documents', 'edit');
  const b = await body(c), old = await one(c);
  const r = await c.env.DB.prepare("UPDATE format_records SET name = ?, won = ?, data = ?, version = version + 1, updated_by = ?, updated_at = datetime('now') WHERE id = ? AND version = ? AND deleted = 0 RETURNING id, version").bind(b.name, b.won, b.data, c.get('user').name, old.id, b.version).first<any>();
  if (!r) throw new HttpError(409, 'This form was changed in another window. Open it again to see the newest version; your entries here are not saved.');
  await logAudit(c, 'update', 'format_records', old.id, { format: old.format_id, name: b.name });
  return c.json({ ...r, revision: old.revision });
});
formatRoutes.delete('/records/:rid', async (c) => {
  requirePerm(c, 'documents', 'delete');
  const old = await one(c);
  await c.env.DB.prepare("UPDATE format_records SET deleted = 1, updated_by = ?, updated_at = datetime('now') WHERE id = ?").bind(c.get('user').name, old.id).run();
  await logAudit(c, 'delete', 'format_records', old.id, { format: old.format_id, name: old.name });
  return c.json({ ok: true });
});

formatRoutes.get('/:id/form', async (c) => { requirePerm(c, 'documents', 'view'); return asset(c.env, `${idOf(c)}.json`, 'application/json; charset=utf-8'); });
formatRoutes.get('/:id/file', async (c) => { requirePerm(c, 'documents', 'view'); return asset(c.env, `${idOf(c)}.bin`, 'application/octet-stream'); });
