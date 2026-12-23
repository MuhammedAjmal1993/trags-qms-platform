import { Hono } from 'hono';
import { byParts, cached } from '../cache';
import { type AppEnv, type Env, HttpError, requirePerm, logAudit, getConfig, getConfigs, can, projectSql, maySee, requireAllProjects, sha256 } from '../lib';
import { ownReport, numberFinding, releaseNumber, takeShown, insertRecord, updateRecord, nextNumber, runSyncRules } from '../core';
import { numberSeries } from '../../shared/shortform';
import { MODULE_OF_REGISTER, type RegisterConfig } from '../../shared/registers';
import { normaliseRow, promote } from '../../shared/logic';
import { putFile, hasR2 } from '../storage';

export const recordRoutes = new Hono<AppEnv>();

const mod = (code: string) => MODULE_OF_REGISTER[code] || 'findings';

recordRoutes.get('/registers', async (c) => {
  const user = c.get('user');
  const cfgs = await getConfigs(c.env);
  // Counted once per data change, not on every page: this reads the whole table. `latest` is the newest year with records.
  const cm: Record<string, { n: number; y: string | null; u: number }> = await (await cached(c.env, 'register-counts' + projectSql(user), async (env) => {
    const rows = await byParts(env, "SELECT register, COUNT(*) AS n, MAX(CASE WHEN substr(COALESCE(plan_date, actual_date, close_date),1,4) <= strftime('%Y','now') THEN substr(COALESCE(plan_date, actual_date, close_date),1,4) END) AS y, SUM(COALESCE(plan_date, actual_date, close_date, '') = '') AS u FROM records <where>" + projectSql(user) + ' GROUP BY register');
    return JSON.stringify(Object.fromEntries(rows.map((x) => [x.register, { n: x.n, y: x.y, u: x.u }])));
  }, { parts: true })).json();
  return c.json([...cfgs.values()].filter((r) => can(user, mod(r.code), 'view')).map((r) => ({ ...r, count: cm[r.code]?.n || 0, latest: cm[r.code]?.y || null, undated: cm[r.code]?.u || 0 })));
});

recordRoutes.get('/registers/:code', async (c) => {
  const cfg = await getConfig(c.env, c.req.param('code'));
  requirePerm(c, mod(cfg.code), 'view');
  return c.json(cfg);
});

// Export template: the register's own Excel sheet without data rows (tools/templates/build.cjs).
// The F271 disposition form, filled in the browser.
recordRoutes.get('/forms/f271', async (c) => {
  requirePerm(c, 'findings', 'view');
  const r = await c.env.ASSETS.fetch(new Request('https://assets.local/import/forms/F271.bin'));
  if (!r.ok || /text\/html/.test(r.headers.get('content-type') || '')) throw new HttpError(404, 'The F271 form is not stored.');
  return new Response(r.body, { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'private, max-age=3600' } });
});
recordRoutes.get('/registers/:code/template', async (c) => {
  const cfg = await getConfig(c.env, c.req.param('code'));
  requirePerm(c, mod(cfg.code), 'export');
  const r = await c.env.ASSETS.fetch(new Request(`https://assets.local/import/forms/${cfg.code}.bin`));
  if (!r.ok || /text\/html/.test(r.headers.get('content-type') || '')) throw new HttpError(404, 'No Excel format is stored for this register.');
  return new Response(r.body, { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'private, max-age=3600' } });
});

function rowOut(r: any) {
  const data = JSON.parse(r.data);
  return { id: r.id, seq: r.seq, data, updated_at: r.updated_at, source: r.source };
}

// List with filters. Returns all matching rows (registers are a few thousand rows at most).
recordRoutes.get('/records/:code', async (c) => {
  const code = c.req.param('code');
  const cfg = await getConfig(c.env, code);
  requirePerm(c, mod(code), 'view');
  const q = c.req.query();
  const where = ['register = ?', 'deleted = 0'];
  const args: unknown[] = [code];
  if (q.won) { where.push('won = ?'); args.push(q.won); }
  if (q.status) { where.push('status = ?'); args.push(q.status); }
  if (q.year) { where.push("(substr(COALESCE(plan_date, actual_date, close_date),1,4) = ?)"); args.push(String(q.year)); }
  if (q.from) { where.push('COALESCE(plan_date, actual_date) >= ?'); args.push(q.from); }
  if (q.to) { where.push('COALESCE(plan_date, actual_date) <= ?'); args.push(q.to); }
  if (q.q) { where.push('data LIKE ?'); args.push(`%${q.q}%`); }
  // The records behind a figure of the monthly report.
  if (q.ids) { where.push('id IN (SELECT value FROM json_each(?))'); args.push(JSON.stringify(q.ids.split(',').map(Number).filter(Number.isInteger).slice(0, 2000))); }
  const limit = Math.min(Number(q.limit || 20000), 20000);
  // Server-side cache keyed by the query and the data version: a year that was opened once (by anyone)
  // is served from one row instead of re-reading the register, until a record changes.
  const u = new URL(c.req.url);
  const mine = projectSql(c.get('user'));
  return cached(c.env, u.pathname + u.search + mine, async () => {
    const r = await c.env.DB.prepare(`SELECT id, seq, data, updated_at, source FROM records WHERE ${where.join(' AND ')}${mine} ORDER BY seq LIMIT ?`).bind(...args, limit).all<any>();
    // Stored data is already JSON: concatenate instead of parse + stringify (keeps CPU low on the free plan).
    return '{"register":' + JSON.stringify(cfg.code) + ',"rows":[' + r.results.map((x) => `{"id":${x.id},"seq":${x.seq},"updated_at":"${x.updated_at}","source":${JSON.stringify(x.source)},"data":${x.data}}`).join(',') + ']}';
  }, { registers: [cfg.code] });
});

recordRoutes.post('/records/:code', async (c) => {
  const code = c.req.param('code');
  await getConfig(c.env, code);
  requirePerm(c, mod(code), 'create');
  const body = await c.req.json<any>();
  const data = body.data || body;
  if (!maySee(c.get('user'), data)) throw new HttpError(403, 'You have no access to this project.');
  // One entry of a form has one request number, so sending it again after a lost answer never makes a second record.
  const req = typeof body.request_id === 'string' && /^[\w-]{8,64}$/.test(body.request_id) ? body.request_id : null;
  const hash = req ? await sha256(JSON.stringify(Object.entries(data).filter(([, v]) => v !== '' && v != null).sort(([a], [b]) => (a < b ? -1 : 1)))) : null;
  if (req && !(await c.env.DB.prepare("INSERT OR IGNORE INTO create_requests (id, hash, at) VALUES (?, ?, datetime('now')) RETURNING id").bind(req, hash).first())) {
    const old = await c.env.DB.prepare('SELECT q.hash, r.id, r.seq, r.data, r.updated_at, r.source, r.register, r.won FROM create_requests q JOIN records r ON r.id = q.record_id WHERE q.id = ?').bind(req).first<any>();
    if (!old || old.register !== code || !maySee(c.get('user'), old)) throw new HttpError(409, 'This entry is still being saved. Look in the register before you enter it again.');
    // The entries were changed after the first sending: the form then saves them as a change of this record.
    return c.json({ ...rowOut(old), ...(old.hash !== hash && { differs: true }) });
  }
  let id: number, given: string | null = null, stored = false;
  try {
    if (code === 'FND' && (body.source || 'form') === 'form') given = await numberFinding(c.env, data);
    await checkDuplicate(c.env, code, data, null);
    id = await insertRecord(c.env, code, data, { user: c.get('user'), source: body.source || 'form', uploadId: body.upload_id ?? null, requestId: req, onStored: () => { stored = true; } });
  } catch (e) {
    if (!stored) { await releaseNumber(c.env, given); if (req) await c.env.DB.prepare('DELETE FROM create_requests WHERE id = ? AND record_id IS NULL').bind(req).run(); }
    throw e;
  }
  await logAudit(c, 'record.create', code, id);
  const r = await c.env.DB.prepare('SELECT id, seq, data, updated_at, source FROM records WHERE id = ?').bind(id).first<any>();
  return c.json(rowOut(r));
});

export async function checkDuplicate(env: Env, code: string, data: Record<string, unknown>, exceptId: number | null) {
  const cfg = await getConfig(env, code);
  const norm = normaliseRow(cfg, data);
  const p = promote(cfg, norm);
  if (!p.row_key.replace(/\|/g, '')) return;
  if (cfg.keyFields.length === 1 && cfg.keyFields[0] === 'uid') return;
  if (/^(n\/?a\|?)+$/i.test(p.row_key)) return;
  const dup = await env.DB.prepare('SELECT id FROM records WHERE register = ? AND deleted = 0 AND row_key = ? AND id <> ?').bind(code, p.row_key, exceptId ?? -1).first<any>();
  if (dup) throw new HttpError(409, `Duplicate key (${cfg.keyFields.join(' + ')}): ${p.row_key.replace(/\|/g, ' / ')} already exists.`);
}

recordRoutes.get('/item/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const r = await c.env.DB.prepare('SELECT * FROM records WHERE id = ?').bind(id).first<any>();
  if (!r || !maySee(c.get('user'), r)) throw new HttpError(404, 'Record not found');
  requirePerm(c, mod(r.register), 'view');
  const hist = await c.env.DB.prepare('SELECT * FROM record_history WHERE record_id = ? ORDER BY id DESC LIMIT 200').bind(id).all();
  const att = await c.env.DB.prepare('SELECT * FROM attachments WHERE record_id = ? ORDER BY id DESC').bind(id).all();
  return c.json({ ...rowOut(r), register: r.register, deleted: r.deleted, history: hist.results, attachments: att.results });
});

recordRoutes.put('/item/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const r = await c.env.DB.prepare('SELECT register, won FROM records WHERE id = ?').bind(id).first<any>();
  if (!r || !maySee(c.get('user'), r)) throw new HttpError(404, 'Record not found');
  requirePerm(c, mod(r.register), 'edit');
  const body = await c.req.json<any>();
  const patch = body.data || body;
  if ('won' in patch && !maySee(c.get('user'), patch)) throw new HttpError(403, 'You have no access to this project.');
  const cur = await c.env.DB.prepare('SELECT data FROM records WHERE id = ?').bind(id).first<any>();
  const before = JSON.parse(cur.data);
  let given: string | null = null;
  // "Next #" in a saved finding: the number is given now, as for a new one.
  const was = patch._no_was, shown = patch._auto_no;
  if (r.register === 'FND' && takeShown(patch)) {
    const full: Record<string, unknown> = { ...before, ...patch }, stored = String(before.finding_no ?? '').trim();
    // Sent again after a lost answer: the number was given the first time and stays.
    const done = stored && numberSeries(full) === numberSeries(before) && (stored === String(shown).trim() || (was !== undefined && stored !== String(was ?? '').trim()));
    if (!done) given = await numberFinding(c.env, full);
    if (given) { patch.finding_no = full.finding_no; patch.report_no = full.report_no; } else delete patch.finding_no;
    if (patch._flags) { patch._flags = { ...patch._flags }; delete patch._flags.finding_no; }
  }
  if (r.register === 'FND') { const full: Record<string, unknown> = { ...before, ...patch }; ownReport(full); if (full.report_no) patch.report_no = full.report_no; }
  try {
    await checkDuplicate(c.env, r.register, { ...before, ...patch }, id);
    await updateRecord(c.env, id, patch, { user: c.get('user'), source: 'form' });
  } catch (e) {
    const now = await c.env.DB.prepare("SELECT json_extract(data,'$.finding_no') AS no FROM records WHERE id = ?").bind(id).first<{ no: string | null }>();
    if (given && now?.no !== patch.finding_no) await releaseNumber(c.env, given);
    throw e;
  }
  await logAudit(c, 'record.update', r.register, id, Object.keys(patch));
  const out = await c.env.DB.prepare('SELECT id, seq, data, updated_at, source FROM records WHERE id = ?').bind(id).first<any>();
  return c.json(rowOut(out));
});

recordRoutes.delete('/item/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const r = await c.env.DB.prepare('SELECT register, uid, won FROM records WHERE id = ?').bind(id).first<any>();
  if (!r || !maySee(c.get('user'), r)) throw new HttpError(404, 'Record not found');
  requirePerm(c, mod(r.register), 'delete');
  await c.env.DB.prepare("UPDATE records SET deleted = 1, updated_by = ?, updated_at = datetime('now') WHERE id = ?").bind(c.get('user').id, id).run();
  await c.env.DB.prepare("INSERT INTO record_history (record_id, register, action, user_id, user_name) VALUES (?,?, 'delete', ?, ?)").bind(id, r.register, c.get('user').id, c.get('user').name).run();
  await logAudit(c, 'record.delete', r.register, id, { uid: r.uid });
  return c.json({ ok: true });
});

recordRoutes.post('/item/:id/restore', async (c) => {
  const id = Number(c.req.param('id'));
  const r = await c.env.DB.prepare('SELECT register, won FROM records WHERE id = ?').bind(id).first<any>();
  if (!r || !maySee(c.get('user'), r)) throw new HttpError(404, 'Record not found');
  requirePerm(c, mod(r.register), 'delete');
  await c.env.DB.prepare('UPDATE records SET deleted = 0 WHERE id = ?').bind(id).run();
  await logAudit(c, 'record.restore', r.register, id);
  return c.json({ ok: true });
});

// Attachments (evidence, signed forms, photos) stored in R2.
recordRoutes.post('/item/:id/attachments', async (c) => {
  const id = Number(c.req.param('id'));
  const r = await c.env.DB.prepare('SELECT register, won FROM records WHERE id = ?').bind(id).first<any>();
  if (!r || !maySee(c.get('user'), r)) throw new HttpError(404, 'Record not found');
  requirePerm(c, mod(r.register), 'edit');
  const form = await c.req.formData();
  const file = form.get('file') as unknown as File | null;
  if (!file || typeof file === 'string') throw new HttpError(400, 'No file.');
  const max = hasR2(c.env) ? 50 : 25;
  if (file.size > max * 1024 * 1024) throw new HttpError(413, `File larger than ${max} MB.`);
  const key = `attachments/${r.register}/${id}/${Date.now()}-${file.name.replace(/[^\w.\- ]+/g, '_')}`;
  await putFile(c.env, key, await file.arrayBuffer(), file.type || 'application/octet-stream');
  await c.env.DB.prepare('INSERT INTO attachments (record_id, register, r2_key, filename, mime, size, uploaded_by) VALUES (?,?,?,?,?,?,?)')
    .bind(id, r.register, key, file.name, file.type, file.size, c.get('user').id).run();
  await logAudit(c, 'attachment.add', r.register, id, { file: file.name });
  return c.json({ ok: true, key });
});

// Bulk upsert used by the Excel import (client sends chunks of up to 200 rows).
recordRoutes.post('/records/:code/bulk', async (c) => {
  requireAllProjects(c);
  const code = c.req.param('code');
  const cfg = await getConfig(c.env, code);
  requirePerm(c, mod(code), 'create');
  requirePerm(c, mod(code), 'edit');
  const body = await c.req.json<{ rows: Record<string, unknown>[]; mode: 'upsert' | 'append'; uploadId?: number; seqStart?: number; matchBy?: 'key' | 'uid' }>();
  const user = c.get('user');
  const res = await bulkUpsert(c.env, cfg, body.rows || [], body.mode || 'upsert', user, body.uploadId ?? null, body.seqStart, body.matchBy || 'key');
  await logAudit(c, 'record.bulk', code, null, res);
  return c.json(res);
});

export async function bulkUpsert(env: Env, cfg: RegisterConfig, rows: Record<string, unknown>[], mode: string, user: any, uploadId: number | null, seqStart?: number, matchBy: 'key' | 'uid' | 'uid-first' = 'key', dry = false) {
  const code = cfg.code;
  // Only stored records with one of these keys are read (through an index), never the whole register.
  // A key can belong to several records (rows that share key values). The n-th row of the file with a key
  // matches the n-th stored record with that key, so repeated keys never overwrite each other.
  // uid-first (Audit Plan): by UID; a row whose UID is not stored may match, by key, a record that has no UID yet.
  type P = ReturnType<typeof promote>;
  const finder = async (col: 'uid' | 'row_key', of: (p: P) => string, onlyWithoutUid = false) => {
    const byKey = new Map<string, any[]>(), used = new Map<string, number>();
    const keys = [...new Set(rows.map((raw) => of(promote(cfg, normaliseRow(cfg, raw)))))].filter((k) => k.replace(/\|/g, ''));
    for (let i = 0; i < keys.length; i += 90) {
      const part = keys.slice(i, i + 90);
      // "+" keeps the planner on the key index.
      const got = await env.DB.prepare(`SELECT id, seq, row_key, uid, data FROM records WHERE register = ? AND ${col} IN (${part.map(() => '?').join(',')}) AND +deleted = 0${onlyWithoutUid ? " AND COALESCE(+uid, '') = ''" : ''}`).bind(code, ...part).all<any>();
      for (const e of got.results.sort((x, y) => x.seq - y.seq || x.id - y.id)) { const k = String(e[col]); const l = byKey.get(k); if (l) l.push(e); else byKey.set(k, [e]); }
    }
    return (p: P) => { const k = of(p); if (!k.replace(/\|/g, '')) return undefined; const i = used.get(k) || 0; const e = byKey.get(k)?.[i]; if (e) used.set(k, i + 1); return e; };
  };
  const uidOf = (p: P) => String(p.uid ?? ''), keyOf = (p: P) => p.row_key;
  const finders = mode !== 'upsert' ? [] : matchBy === 'uid' ? [await finder('uid', uidOf)] : matchBy === 'uid-first' ? [await finder('uid', uidOf), await finder('row_key', keyOf, true)] : [await finder('row_key', keyOf)];
  const find = (p: P) => { for (const f of finders) { const e = f(p); if (e) return e; } return undefined; };
  // Asked per deleted flag: each answer is then one index entry instead of the whole register.
  const maxSeq = await env.DB.prepare('SELECT MAX(COALESCE((SELECT MAX(seq) FROM records WHERE register = ?1 AND deleted = 0), 0), COALESCE((SELECT MAX(seq) FROM records WHERE register = ?1 AND deleted = 1), 0)) AS m').bind(code).first<{ m: number }>();
  let seq = seqStart ?? (maxSeq?.m ?? 0);
  let inserted = 0, updated = 0, unchanged = 0;
  const stmts: D1PreparedStatement[] = [];
  const COLS = 'uid, row_key, won, client, status, category, sub_category, ext_int, finding_type, report_no, process, criticality, plan_date, actual_date, close_date, due_date, num1, num2, num3, num4';
  for (const raw of rows) {
    const data = normaliseRow(cfg, raw);
    const p = promote(cfg, data);
    const vals = [p.uid, p.row_key, p.won, p.client, p.status, p.category, p.sub_category, p.ext_int, p.finding_type, p.report_no, p.process, p.criticality, p.plan_date, p.actual_date, p.close_date, p.due_date, p.num1, p.num2, p.num3, p.num4];
    seq += 1;
    const hit = find(p); // no stored record left for this occurrence → insert
    if (hit) {
      const before = JSON.parse(hit.data);
      const merged = { ...before, ...data, _flags: before._flags };
      const changes: Record<string, unknown[]> = {};
      for (const key of Object.keys(data)) if (JSON.stringify(before[key] ?? null) !== JSON.stringify(data[key] ?? null)) changes[key] = [before[key] ?? null, data[key] ?? null];
      if (!Object.keys(changes).length) { unchanged++; continue; }
      const mp = promote(cfg, merged);
      const mvals = [mp.uid, mp.row_key, mp.won, mp.client, mp.status, mp.category, mp.sub_category, mp.ext_int, mp.finding_type, mp.report_no, mp.process, mp.criticality, mp.plan_date, mp.actual_date, mp.close_date, mp.due_date, mp.num1, mp.num2, mp.num3, mp.num4];
      stmts.push(env.DB.prepare(`UPDATE records SET ${COLS.split(', ').map((x) => `${x} = ?`).join(', ')}, data = ?, updated_by = ?, updated_at = datetime('now'), upload_id = COALESCE(?, upload_id) WHERE id = ?`).bind(...mvals, JSON.stringify(merged), user?.id ?? null, uploadId, hit.id));
      stmts.push(env.DB.prepare("INSERT INTO record_history (record_id, register, action, changes, user_id, user_name) VALUES (?,?, 'update:import', ?, ?, ?)").bind(hit.id, code, JSON.stringify(changes), user?.id ?? null, user?.name ?? null));
      updated++;
    } else {
      stmts.push(env.DB.prepare(`INSERT INTO records (register, ${COLS}, seq, data, source, upload_id, created_by, updated_by) VALUES (?,${'?,'.repeat(20)}?,?,'import',?,?,?)`).bind(code, ...vals, seq, JSON.stringify(data), uploadId, user?.id ?? null, user?.id ?? null));
      inserted++;
    }
  }
  // dry = count only (used by register sync to check a file before writing anything).
  if (!dry) for (let i = 0; i < stmts.length; i += 80) await env.DB.batch(stmts.slice(i, i + 80));
  return { inserted, updated, unchanged, total: rows.length };
}

// Recompute derived links after an import (Audit Plan counts from the Finding Register).
recordRoutes.post('/records/:code/resync', async (c) => {
  requireAllProjects(c);
  const code = c.req.param('code');
  requirePerm(c, mod(code), 'edit');
  const ids = await c.env.DB.prepare('SELECT id FROM records WHERE register = ? AND deleted = 0 AND report_no IS NOT NULL').bind(code).all<{ id: number }>();
  for (const r of ids.results) await runSyncRules(c.env, code, r.id, { user: c.get('user'), source: 'sync' });
  return c.json({ ok: true, processed: ids.results.length });
});

// Full reload of a register from Excel: soft-delete current rows first (admin only, logged, restorable).
recordRoutes.post('/records/:code/clear', async (c) => {
  requireAllProjects(c);
  const code = c.req.param('code');
  requirePerm(c, 'admin', 'delete');
  // Counted before: the number of changes reported by the update also includes the change notes of the database.
  const n = Number(await c.env.DB.prepare('SELECT COUNT(*) AS n FROM records WHERE register = ? AND deleted = 0').bind(code).first('n')) || 0;
  await c.env.DB.prepare("UPDATE records SET deleted = 1, updated_by = ?, updated_at = datetime('now') WHERE register = ? AND deleted = 0").bind(c.get('user').id, code).run();
  await logAudit(c, 'record.clear', code, null, { rows: n });
  return c.json({ ok: true, cleared: n });
});

recordRoutes.get('/records/:code/duplicates', async (c) => {
  const code = c.req.param('code');
  requirePerm(c, mod(code), 'view');
  const r = await c.env.DB.prepare("SELECT row_key, COUNT(*) AS n, GROUP_CONCAT(id) AS ids FROM records WHERE register = ? AND deleted = 0 AND row_key IS NOT NULL AND REPLACE(row_key,'|','') <> '' AND LOWER(row_key) NOT IN ('n/a','na')" + projectSql(c.get('user')) + " GROUP BY row_key HAVING n > 1").bind(code).all();
  return c.json(r.results);
});

recordRoutes.get('/deleted/:code', async (c) => {
  const code = c.req.param('code');
  requirePerm(c, mod(code), 'delete');
  const r = await c.env.DB.prepare(`SELECT id, seq, data, updated_at, source FROM records WHERE register = ? AND deleted = 1${projectSql(c.get('user'))} ORDER BY updated_at DESC LIMIT 500`).bind(code).all<any>();
  return c.json(r.results.map(rowOut));
});

recordRoutes.get('/numbering/next/:series', async (c) => {
  return c.json({ value: await nextNumber(c.env, c.req.param('series'), c.req.query('year') ? Number(c.req.query('year')) : undefined, true) });
});
recordRoutes.post('/numbering/reserve/:series', async (c) => {
  const s = await c.env.DB.prepare('SELECT register FROM numbering_series WHERE code = ?').bind(c.req.param('series')).first<any>();
  if (s?.register) requirePerm(c, mod(s.register), 'create');
  const v = await nextNumber(c.env, c.req.param('series'), c.req.query('year') ? Number(c.req.query('year')) : undefined);
  await logAudit(c, 'numbering.reserve', 'numbering', c.req.param('series'), { value: v });
  return c.json({ value: v });
});
recordRoutes.get('/numbering', async (c) => {
  const r = await c.env.DB.prepare('SELECT code, label, pattern, register, field FROM numbering_series WHERE active = 1 ORDER BY code').all();
  return c.json(r.results);
});

// Work orders
recordRoutes.get('/workorders', async (c) => {
  requirePerm(c, 'workorders', 'view');
  const r = await c.env.DB.prepare(`SELECT w.*, (SELECT COUNT(*) FROM records r WHERE r.won = w.won AND r.deleted = 0) AS linked FROM work_orders w WHERE 1=1${projectSql(c.get('user'), 'w')} ORDER BY w.won`).all();
  return c.json(r.results);
});
recordRoutes.post('/workorders', async (c) => {
  requirePerm(c, 'workorders', 'create');
  const b = await c.req.json<any>();
  const list: any[] = Array.isArray(b) ? b : [b];
  if (!list.every((w) => maySee(c.get('user'), w))) throw new HttpError(403, 'You have no access to this project.');
  const stmts = list.filter((w) => w.won).map((w) => c.env.DB.prepare(`INSERT INTO work_orders (won, client, project_no, contract_no, title, project_name, location, project_manager, qc_lead, status, start_date, end_date, notes, updated_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(won) DO UPDATE SET client=COALESCE(excluded.client, client), project_no=COALESCE(excluded.project_no, project_no), contract_no=COALESCE(excluded.contract_no, contract_no),
     title=COALESCE(excluded.title, title), project_name=COALESCE(excluded.project_name, project_name), location=COALESCE(excluded.location, location), project_manager=COALESCE(excluded.project_manager, project_manager),
     qc_lead=COALESCE(excluded.qc_lead, qc_lead), status=COALESCE(excluded.status, status), start_date=COALESCE(excluded.start_date, start_date), end_date=COALESCE(excluded.end_date, end_date), notes=COALESCE(excluded.notes, notes), updated_by=excluded.updated_by, updated_at=datetime('now')`)
    .bind(String(w.won).replace(/\.0$/, '').trim(), w.client ?? null, w.project_no ?? null, w.contract_no ?? null, w.title ?? null, w.project_name ?? null, w.location ?? null, w.project_manager ?? null, w.qc_lead ?? null, w.status ?? null, w.start_date ?? null, w.end_date ?? null, w.notes ?? null, c.get('user').id));
  for (let i = 0; i < stmts.length; i += 80) await c.env.DB.batch(stmts.slice(i, i + 80));
  await logAudit(c, 'workorder.upsert', 'work_order', list.length === 1 ? list[0].won : null, { count: list.length });
  return c.json({ ok: true, count: stmts.length });
});
recordRoutes.put('/workorders/:won', async (c) => {
  requirePerm(c, 'workorders', 'edit');
  const b = await c.req.json<any>();
  const won = c.req.param('won');
  if (!maySee(c.get('user'), { won })) throw new HttpError(404, 'Work order not found');
  await c.env.DB.prepare(`UPDATE work_orders SET client=?, project_no=?, contract_no=?, title=?, project_name=?, location=?, project_manager=?, qc_lead=?, status=?, start_date=?, end_date=?, health_override=?, notes=?, updated_by=?, updated_at=datetime('now') WHERE won=?`)
    .bind(b.client ?? null, b.project_no ?? null, b.contract_no ?? null, b.title ?? null, b.project_name ?? null, b.location ?? null, b.project_manager ?? null, b.qc_lead ?? null, b.status ?? null, b.start_date ?? null, b.end_date ?? null, b.health_override ?? null, b.notes ?? null, c.get('user').id, won).run();
  await logAudit(c, 'workorder.update', 'work_order', won);
  return c.json({ ok: true });
});
