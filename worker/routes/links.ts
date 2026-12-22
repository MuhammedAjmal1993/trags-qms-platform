// Links between records: "Comes from" and "Leads to".
import { Hono } from 'hono';
import { type AppEnv, type Env, HttpError, can, getConfig, logAudit, maySee, projectSql, requirePerm } from '../lib';
import { MODULE_OF_REGISTER } from '../../shared/registers';
import { KINDS, NOT_SEARCHED, UID_KEY, isEmptyRef, linkKey, matchFindings, norm, reportsIn, type LinkRow } from '../../shared/links';
import { RECORD_NO, RECORD_TEXT } from '../../shared/sqlrules';

export const linkRoutes = new Hono<AppEnv>();
const SIDE = 100;
const mod = (code: string) => MODULE_OF_REGISTER[code] || 'findings';
type User = AppEnv['Variables']['user'];
interface Rec { id: number; register: string; uid: string | null; row_key: string | null; report_no: string | null; won: string | null; status: string | null; deleted: number; no: string | null; text: string | null; finding_no: string | null; finding_ref: string | null; risk_ref: string | null }
interface Stored { id: number; from_id: number; from_reg: string; from_key: string; to_id: number; to_reg: string; to_key: string; kind: string; note: string | null }

const COLS = `r.id, r.register, r.uid, r.row_key, r.report_no, r.won, r.status, r.deleted, ${RECORD_NO('r')} AS no, ${RECORD_TEXT('r')} AS text, ${['finding_no', 'finding_ref', 'risk_ref'].map((k) => `json_extract(r.data,'$.${k}') AS ${k}`).join(', ')}`;
// Each search on a number names its index (worker/schema.ts), so the database can never read the whole register instead.
const F = (k: string) => `UPPER(TRIM(json_extract(r.data,'$.${k}')))`;
const BY_REPORT = (reg: string) => `INDEXED BY ix_link_report WHERE r.register = '${reg}' AND r.register IN ('AUD','FND','CAI') AND UPPER(TRIM(r.report_no)) = ? AND +r.deleted = 0`;
const BY_FINDING = `INDEXED BY ix_link_finding WHERE r.register = 'FND' AND ${F('finding_no')} = ? AND +r.deleted = 0`;
const BY_TRAINING = `INDEXED BY ix_link_training WHERE r.register = 'TRN' AND ${F('finding_ref')} IN (SELECT value FROM json_each(?)) AND +r.deleted = 0`;
const BY_RISK = `INDEXED BY ix_link_risk WHERE r.register = 'FND' AND ${F('risk_ref')} = ? AND +r.deleted = 0`;
const BY_UID = `WHERE r.register = ? AND r.uid = ? AND +r.deleted = 0`;
const sel = (env: Env, where: string, ...a: unknown[]) => env.DB.prepare(`SELECT ${COLS} FROM records r ${where} ORDER BY r.id LIMIT 1000`).bind(...a);

const readRecord = (env: Env, id: number) => sel(env, 'WHERE r.id = ?', id).first<Rec>();
const mayView = (u: User, r: { register: string; won: string | null }) => can(u, mod(r.register), 'view') && maySee(u, r);

/** Live records that carry one of the numbers: "register\nkey" -> records. */
async function byKeys(env: Env, keys: [string, string][]): Promise<Map<string, Rec[]>> {
  const out = new Map<string, Rec[]>();
  const list = [...new Map(keys.filter((k) => k[1]).map((k) => [k.join('\n'), k])).values()];
  if (!list.length) return out;
  // CROSS JOIN: the list first, then the index of the records.
  const q = (col: string, l: [string, string][]) => env.DB.prepare(`SELECT ${COLS}, json_extract(j.value,'$[1]') AS k FROM json_each(?) j CROSS JOIN records r WHERE r.register = json_extract(j.value,'$[0]') AND r.${col} = json_extract(j.value,'$[1]') AND +r.deleted = 0`).bind(JSON.stringify(l));
  const [u, k] = await env.DB.batch<any>([q('uid', list.filter((x) => UID_KEY.includes(x[0]))), q('row_key', list)]);
  for (const r of u.results) out.set(`${r.register}\n${r.k}`, [...(out.get(`${r.register}\n${r.k}`) || []), r]);
  const viaUid = new Set(out.keys());
  for (const r of k.results) { const n = `${r.register}\n${r.k}`; if (!viaUid.has(n)) out.set(n, [...(out.get(n) || []), r]); }
  return out;
}

/** The stored links of a record, by its id, and by its number when the record of the link no longer exists. */
async function storedLinks(env: Env, rec: Rec): Promise<{ from: Stored[]; to: Stored[]; sameNumber: boolean }> {
  const key = linkKey(rec.register, rec), P = (s: string, ...a: unknown[]) => env.DB.prepare(s).bind(...a);
  const gone = (side: string) => `NOT EXISTS (SELECT 1 FROM records x WHERE x.id = l.${side}_id AND +x.deleted = 0)`;
  const [a, b, c, d, same] = await env.DB.batch<any>([
    P('SELECT * FROM record_links WHERE to_id = ? ORDER BY id', rec.id), P(`SELECT * FROM record_links l WHERE to_reg = ? AND to_key = ? AND to_key <> '' AND to_id <> ? AND ${gone('to')} ORDER BY id`, rec.register, key, rec.id),
    P('SELECT * FROM record_links WHERE from_id = ? ORDER BY id', rec.id), P(`SELECT * FROM record_links l WHERE from_reg = ? AND from_key = ? AND from_key <> '' AND from_id <> ? AND ${gone('from')} ORDER BY id`, rec.register, key, rec.id),
    P(`SELECT COUNT(*) AS n FROM records r WHERE r.register = ? AND r.${UID_KEY.includes(rec.register) && rec.uid === key ? 'uid' : 'row_key'} = ? AND +r.deleted = 0`, rec.register, key),
  ]);
  return { from: [...a.results, ...b.results], to: [...c.results, ...d.results], sameNumber: b.results.length + d.results.length > 0 && same.results[0].n > 1 };
}

interface Found { l: Stored; rec: Rec | null; known: Rec | null; unclear: boolean }
/** Finds the other record of each link: by id, and when that record was replaced, by its number. It never picks one of several. */
async function resolve(env: Env, links: { l: Stored; side: 'from' | 'to' }[]): Promise<Found[]> {
  if (!links.length) return [];
  const id = (x: typeof links[0]) => x.l[`${x.side}_id`], key = (x: typeof links[0]): [string, string] => [x.l[`${x.side}_reg`], x.l[`${x.side}_key`]];
  const rows = (await sel(env, 'WHERE r.id IN (SELECT value FROM json_each(?))', JSON.stringify([...new Set(links.map(id))])).all<Rec>()).results, ids = new Map(rows.map((r) => [r.id, r]));
  const lost = links.filter((x) => { const r = ids.get(id(x)); return !r || r.deleted; });
  const keys = lost.length ? await byKeys(env, lost.map(key)) : new Map<string, Rec[]>();
  return links.map((x) => {
    const known = ids.get(id(x)) ?? null;
    if (known && !known.deleted) return { l: x.l, rec: known, known, unclear: false };
    const l = keys.get(key(x).join('\n')) || [];
    return { l: x.l, rec: l.length === 1 ? l[0] : null, known: l[0] ?? known, unclear: l.length > 1 };
  });
}

type Auto = { kind: string; rec: Rec };
/** Links that follow from an equal number. Nothing is stored, and a number that is not clear gives no link. */
async function autoLinks(env: Env, r: Rec): Promise<{ from: Auto[]; to: Auto[] }> {
  const from: Auto[] = [], to: Auto[] = [], rep = norm(r.report_no), no = norm(r.finding_no), hasRep = !isEmptyRef(rep), hasNo = !isEmptyRef(no);
  const all = async (list: D1PreparedStatement[]) => (list.length ? (await env.DB.batch<any>(list)).map((x) => x.results as Rec[]) : []);
  const as = (kind: string, l: Rec[]) => l.map((rec) => ({ kind, rec }));
  const twin = (l: Rec[]) => l.filter((x) => norm(x.finding_no) === no);
  if (r.register === 'AUD' && hasRep) to.push(...as('raised', (await all([sel(env, BY_REPORT('FND'), rep)]))[0]));
  if (r.register === 'CAI' && hasRep && hasNo) from.push(...as('action', twin((await all([sel(env, BY_REPORT('FND'), rep)]))[0])));
  if (r.register === 'FND') {
    const risk = !isEmptyRef(r.risk_ref);
    const res = await all([
      ...(hasRep ? [sel(env, BY_REPORT('AUD'), rep), sel(env, BY_REPORT('CAI'), rep)] : []),
      ...(hasNo ? [sel(env, BY_FINDING, no), sel(env, BY_TRAINING, JSON.stringify([no, ...(hasRep ? [' ', '/', '-'].map((s) => rep + s + no) : [])]))] : []),
      ...(risk ? [sel(env, BY_UID, 'RSK', String(r.risk_ref).trim())] : []),
    ]);
    if (hasRep) { from.push(...as('raised', res.shift()!)); const cai = res.shift()!; if (hasNo) to.push(...as('action', twin(cai))); }
    if (hasNo) { const same = res.shift()!.map((x) => ({ id: x.id, report: x.report_no, no: x.finding_no })); to.push(...as('training', res.shift()!.filter((t) => { const m = matchFindings(t.finding_ref || '', same); return m.length === 1 && m[0].id === r.id; }))); }
    if (risk) to.push(...as('risk', res.shift()!));
  }
  if (r.register === 'TRN' && !isEmptyRef(r.finding_ref)) {
    const ref = norm(r.finding_ref), l = (await all([sel(env, BY_FINDING, ref), ...reportsIn(ref).map((p) => sel(env, BY_REPORT('FND'), p))])).flat();
    const m = matchFindings(ref, [...new Map(l.map((x) => [x.id, { report: x.report_no, no: x.finding_no, rec: x }])).values()]);
    if (m.length === 1) from.push({ kind: 'training', rec: m[0].rec });
  }
  if (r.register === 'RSK' && !isEmptyRef(r.uid)) from.push(...as('risk', (await all([sel(env, BY_RISK, norm(r.uid))]))[0]));
  return { from, to };
}

// ---- search and references without a link (before /:id) ----------------------------------------
linkRoutes.get('/find', async (c) => {
  const reg = c.req.query('register') || '', q = (c.req.query('q') || '').trim();
  await getConfig(c.env, reg);
  requirePerm(c, mod(reg), 'view');
  if (NOT_SEARCHED.includes(reg)) throw new HttpError(400, 'This register is too large to search here.');
  const like = `%${q.replace(/[\\%_]/g, (m) => '\\' + m)}%`;
  const r = await c.env.DB.prepare(`SELECT ${COLS} FROM records r WHERE r.register = ? AND r.deleted = 0${projectSql(c.get('user'), 'r')}${q ? " AND (r.uid LIKE ?2 ESCAPE '\\' OR r.report_no LIKE ?2 ESCAPE '\\' OR r.data LIKE ?2 ESCAPE '\\')" : ''} ORDER BY r.seq DESC LIMIT 20`).bind(...(q ? [reg, like] : [reg])).all<Rec>();
  return c.json(r.results.map((x) => ({ id: x.id, register: x.register, no: x.no || x.uid || '', text: x.text || '', status: x.status })));
});

linkRoutes.get('/unmatched', async (c) => {
  const reg = c.req.query('register') === 'FND' ? 'FND' : 'TRN', after = Number(c.req.query('after')) || 0, u = c.get('user'), env = c.env;
  const other = reg === 'TRN' ? 'FND' : 'RSK', field = reg === 'TRN' ? 'finding_ref' : 'risk_ref';
  requirePerm(c, mod(reg), 'view'); requirePerm(c, mod(other), 'view');
  const [rows, targets] = await env.DB.batch<any>([
    env.DB.prepare(`SELECT r.id, r.register, ${RECORD_NO('r')} AS no, TRIM(json_extract(r.data,'$.${field}')) AS value FROM records r WHERE r.register = '${reg}' AND ${F(field)} > '' AND r.id > ? AND +r.deleted = 0${projectSql(u, 'r')} ORDER BY r.id`).bind(after),
    env.DB.prepare(`SELECT id, uid, report_no AS report, json_extract(data,'$.finding_no') AS no FROM records WHERE register = '${other}' AND deleted = 0`),
  ]);
  const uids = new Map<string, number>(); for (const t of targets.results) uids.set(norm(t.uid), (uids.get(norm(t.uid)) || 0) + 1);
  const out: { id: number; register: string; no: string; field: string; value: string; matches: number }[] = [];
  for (const r of rows.results) {
    if (isEmptyRef(r.value)) continue;
    const matches = reg === 'TRN' ? matchFindings(r.value, targets.results as any[]).length : uids.get(norm(r.value)) || 0;
    if (matches !== 1) out.push({ id: r.id, register: r.register, no: r.no || '', field, value: String(r.value), matches });
    if (out.length === 100) break;
  }
  return c.json(out);
});

// ---- links of one record -------------------------------------------------------------------------
linkRoutes.get('/:id{[0-9]+}', async (c) => {
  const env = c.env, u = c.get('user'), rec = await readRecord(env, Number(c.req.param('id')));
  if (!rec || !maySee(u, rec)) throw new HttpError(404, 'Record not found');
  requirePerm(c, mod(rec.register), 'view');
  const stored = await storedLinks(env, rec), auto = await autoLinks(env, rec);
  const found = await resolve(env, [...stored.from.map((l) => ({ l, side: 'from' as const })), ...stored.to.map((l) => ({ l, side: 'to' as const }))]);
  let hidden = 0;
  const show = (r: Rec): LinkRow['record'] => ({ id: r.id, register: r.register, no: r.no || r.uid || '', text: r.text || '', status: r.status });
  const side = (s: 'from' | 'to', list: Found[], more: Auto[]) => {
    const label = (kind: string) => KINDS[kind]?.[s === 'to' ? 'from' : 'to'] ?? kind, rows: LinkRow[] = [], have = new Set<string>();
    for (const f of list) {
      const register = f.l[`${s}_reg`], key = f.l[`${s}_key`].replace(/\|/g, ' / ');
      if (!mayView(u, { register, won: f.known?.won ?? null })) { hidden++; continue; }
      if (f.rec) have.add(`${f.l.kind}:${f.rec.id}`);
      rows.push({ link: f.l.id, kind: f.l.kind, label: label(f.l.kind), auto: false, note: f.l.note, gone: !f.rec && !f.unclear, unclear: f.unclear || stored.sameNumber, register, key, record: f.rec && show(f.rec) });
    }
    for (const a of more) {
      if (have.has(`${a.kind}:${a.rec.id}`)) continue;
      if (!mayView(u, a.rec)) { hidden++; continue; }
      rows.push({ link: null, kind: a.kind, label: label(a.kind), auto: true, note: null, gone: false, unclear: false, register: a.rec.register, key: linkKey(a.rec.register, a.rec).replace(/\|/g, ' / '), record: show(a.rec) });
    }
    return rows;
  };
  const from = side('from', found.slice(0, stored.from.length), auto.from), to = side('to', found.slice(stored.from.length), auto.to);
  return c.json({ from: from.slice(0, SIDE), to: to.slice(0, SIDE), hidden, more: Math.max(0, from.length - SIDE) + Math.max(0, to.length - SIDE) });
});

linkRoutes.post('/', async (c) => {
  const env = c.env, u = c.get('user'), b = await c.req.json<{ from?: number; to?: number; kind?: string; note?: string }>();
  if (!b.kind || !Object.hasOwn(KINDS, b.kind)) throw new HttpError(400, 'Choose what the link means.');
  if (!Number.isInteger(b.from) || !Number.isInteger(b.to)) throw new HttpError(400, 'Choose a record.');
  if (b.from === b.to) throw new HttpError(400, 'A record cannot be linked to itself.');
  const [from, to] = [await readRecord(env, b.from!), await readRecord(env, b.to!)];
  if (!from || !to || from.deleted || to.deleted || !maySee(u, from) || !maySee(u, to)) throw new HttpError(404, 'Record not found');
  requirePerm(c, mod(from.register), 'edit'); requirePerm(c, mod(to.register), 'view');
  const old = await storedLinks(env, from), list = await resolve(env, [...old.to.map((l) => ({ l, side: 'to' as const })), ...(b.kind === 'related' ? old.from.map((l) => ({ l, side: 'from' as const })) : [])]);
  if (list.some((f) => f.l.kind === b.kind && f.rec?.id === to.id)) throw new HttpError(409, 'This link exists already. Nothing was saved.');
  const r = await env.DB.prepare('INSERT OR IGNORE INTO record_links (from_id, from_reg, from_key, to_id, to_reg, to_key, kind, note, created_by) VALUES (?,?,?,?,?,?,?,?,?) RETURNING id')
    .bind(from.id, from.register, linkKey(from.register, from), to.id, to.register, linkKey(to.register, to), b.kind, String(b.note || '').trim().slice(0, 500) || null, u.name).first<{ id: number }>();
  if (!r) throw new HttpError(409, 'This link exists already. Nothing was saved.');
  await logAudit(c, 'link.add', from.register, from.id, { link: r.id, kind: b.kind, to: to.id, register: to.register });
  return c.json({ ok: true, id: r.id });
});

linkRoutes.delete('/:link{[0-9]+}', async (c) => {
  const env = c.env, u = c.get('user'), l = await env.DB.prepare('SELECT * FROM record_links WHERE id = ?').bind(Number(c.req.param('link'))).first<Stored>();
  const ends = l ? await resolve(env, [{ l, side: 'from' }, { l, side: 'to' }]) : [];
  if (!l || !ends.every((e) => maySee(u, { won: e.known?.won }))) throw new HttpError(404, 'Link not found');
  requirePerm(c, mod(l.from_reg), 'edit'); requirePerm(c, mod(l.to_reg), 'view');
  await env.DB.prepare('DELETE FROM record_links WHERE id = ?').bind(l.id).run();
  await logAudit(c, 'link.remove', l.from_reg, l.from_id, { link: l.id, kind: l.kind, to: l.to_id, register: l.to_reg });
  return c.json({ ok: true });
});
