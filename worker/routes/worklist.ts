// Task list, quality calendar and PDCA page. Every answer holds only what the user may see, so the stored answer is kept
// for each set of rights and projects.
import { Hono } from 'hono';
import { type AppEnv, type Env, HttpError, can, projectSql, requirePerm } from '../lib';
import { cached } from '../cache';
import { findingNumber } from '../core';
import { ADD_REGISTERS, givesNumber } from '../../shared/shortform';
import { MODULE_OF_REGISTER } from '../../shared/registers';
import { addDays, toIsoDate, today as qatarDay } from '../../shared/logic';
import { trackOf } from '../../shared/track';
import { isEmptyRef, norm } from '../../shared/links';
import { PDCA_FIELDS, PDCA_REGISTERS, pdcaOf } from '../../shared/pdca';
import { ACTION_OPEN, AUDIT_OPEN, DONE, ENDED, FINDING_DUE, FINDING_OPEN, FINISHED_BEFORE, RECORD_NO, RECORD_TEXT, TRAINING_OPEN } from '../../shared/sqlrules';
import { SOON, type Earlier, type PdcaItem, type Task, type TaskKind } from '../../shared/worklist';
import { rhythm, typedDate, type CalItem } from '../../shared/calendar';

export const worklistRoutes = new Hono<AppEnv>();
type User = AppEnv['Variables']['user'];
const MODS = [...new Set([...Object.values(MODULE_OF_REGISTER), 'documents'])].sort();
const sees = (u: User, code: string) => can(u, MODULE_OF_REGISTER[code] || 'findings', 'view');
/** Part of the key of every stored answer: the modules and the projects of the user. */
const rightsKey = (u: User) => `|${MODS.filter((m) => can(u, m, 'view')).join()}|${u.wons ? u.wons.join() : '*'}`;
const J = (k: string, as = k) => `json_extract(data,'$.${k}') AS ${as}`;
const BASE = `id, register, ${RECORD_NO()} AS no, ${RECORD_TEXT()} AS text, won, ${J('primary', 'prim')}`;
type Row = { id: number; register: string; no: string | null; text: string | null; won: string | null; prim: string | null } & Record<string, any>;
const open = (r: { register: string; id: number }) => `/r/${r.register}?id=${r.id}`;
const run = async (env: Env, list: [string, unknown[]][]) => (list.length ? (await env.DB.batch<any>(list.map(([s, a]) => env.DB.prepare(s).bind(...a)))).map((r) => r.results as Row[]) : []);

// Open records of former years that are not on the list; they are counted, never shown as done.
const MAIN_YEAR = ['AUD', 'TRN', 'LLR', 'CFB'];
const earlierSql = (u: User, code: string, today: string): [string, unknown[]] => [`SELECT register, COUNT(*) AS n FROM records WHERE register='${code}' AND deleted=0${projectSql(u)} AND plan_date >= '${FINISHED_BEFORE}' AND plan_date < ? AND NOT ${ENDED}${code === 'AUD' || code === 'TRN' ? ' AND actual_date IS NULL' : ''} GROUP BY register`, [`${today.slice(0, 4)}-01-01`]];

// ---- task list ---------------------------------------------------------------------------------------
worklistRoutes.get('/tasks', async (c) => {
  const u = c.get('user');
  return cached(c.env, `worklist:tasks${rightsKey(u)}`, async (env) => {
    const today = qatarDay(), mine = projectSql(u), kinds: { kind: TaskKind; sql: string; code?: string }[] = [];
    const rec = (kind: TaskKind, code: string, where: string, due: string, owner: string) => { if (sees(u, code)) kinds.push({ kind, code, sql: `SELECT ${BASE}, ${owner} AS owner, ${due} AS due FROM records WHERE ${where}${mine} AND (${due} IS NULL OR ${due} <= ?)` }); };
    const o = (k: string) => `json_extract(data,'$.${k}')`;
    rec('audit', 'AUD', AUDIT_OPEN, 'plan_date', o('auditor'));
    rec('finding', 'FND', FINDING_OPEN, FINDING_DUE, `COALESCE(${o('actionee')}, ${o('recipient')})`);
    rec('training', 'TRN', TRAINING_OPEN, 'plan_date', o('conducted_by'));
    rec('mrm', 'MRA', ACTION_OPEN, 'due_date', o('owner'));
    rec('transition', 'ITT', `register='ITT' AND deleted=0 AND NOT ${ENDED}`, 'due_date', o('owner'));
    for (const code of ['CRT', 'PCR', 'ASM']) rec('certificate', code, `register='${code}' AND deleted=0 AND due_date IS NOT NULL`, 'due_date', code === 'ASM' ? o('responsible') : 'NULL');
    rec('welder', 'WLD', "register='WLD' AND deleted=0 AND due_date IS NOT NULL AND LOWER(COALESCE(status,'')) <> 'inactive'", 'due_date', 'NULL');
    if (can(u, 'documents', 'view')) for (const [kind, col] of [['certificate', 'expiry_date'], ['document', 'review_date']] as const) kinds.push({ kind, sql: `SELECT id, NULL AS register, doc_no AS no, title AS text, NULL AS won, NULL AS prim, owner, ${col} AS due FROM documents WHERE status <> 'Withdrawn' AND ${col} IS NOT NULL AND ${col} <= ?` });
    if (can(u, 'findings', 'view')) kinds.push({ kind: 'review', sql: `SELECT id, NULL AS register, ref AS no, substr(COALESCE(json_extract(data,'$.description'), kind),1,240) AS text, json_extract(data,'$.won') AS won, NULL AS prim, NULL AS owner, date(created_at,'+3 hours','+2 day') AS due FROM submissions WHERE status='Pending'${u.wons ? ` AND json_extract(data,'$.won') IN (SELECT value FROM json_each('${JSON.stringify(u.wons.filter((w) => /^\d+$/.test(w)))}'))` : ''} AND ?1 = ?1` });
    const early = MAIN_YEAR.filter((x) => sees(u, x));
    const res = await run(env, [...kinds.map((k): [string, unknown[]] => [k.sql, [addDays(today, SOON[k.kind])]]), ...early.map((x) => earlierSql(u, x, today))]);
    const tasks: Task[] = [], certs = new Set<string>(), plain = (v: unknown) => norm(v).replace(/[^A-Z0-9]/g, '');
    kinds.forEach((k, i) => { for (const r of res[i]) {
      const due = toIsoDate(r.due);
      if (k.kind === 'certificate' && !isEmptyRef(r.no)) { if (!k.code && certs.has(plain(r.no))) continue; if (k.code === 'CRT') certs.add(plain(r.no)); } // one certificate, kept in two places
      tasks.push({ kind: k.kind, id: r.id, register: k.code ?? null, no: r.no || '', text: r.text || '', due, days: due ? Math.round((Date.parse(due) - Date.parse(today)) / 86400000) : null, won: r.won ?? null, track: k.code ? trackOf(k.code, { primary: r.prim, won: r.won }) : k.kind === 'review' ? trackOf('NFI', { won: r.won }) : 'QMS', owner: r.owner ?? null, to: k.code ? open({ register: k.code, id: r.id }) : k.kind === 'review' ? '/review' : k.kind === 'document' ? '/documents' : '/documents?tab=cert' });
    } });
    tasks.sort((a, b) => (a.due === b.due ? 0 : a.due === null ? 1 : b.due === null ? -1 : a.due < b.due ? -1 : 1));
    return JSON.stringify({ today, tasks, earlier: res.slice(kinds.length).flat() as unknown as Earlier[] });
  }, { parts: true });
});

// ---- PDCA ------------------------------------------------------------------------------------------------
const LONG = ['root_cause', 'correction', 'corrective_action', 'mitigation', 'action'];
worklistRoutes.get('/pdca', async (c) => {
  const u = c.get('user');
  return cached(c.env, `worklist:pdca${rightsKey(u)}`, async (env) => {
    const today = qatarDay(), year = `${today.slice(0, 4)}-01-01`, mine = projectSql(u), codes = PDCA_REGISTERS.filter((x) => sees(u, x));
    const fields = PDCA_FIELDS.map((k) => (LONG.includes(k) ? `substr(TRIM(json_extract(data,'$.${k}')),1,1) AS ${k}` : J(k))).join(', ');
    // What is surely done is left out here; pdcaOf decides about the rest.
    const left = (x: string) => (x === 'FND' ? `(plan_date IS NULL OR plan_date >= '${FINISHED_BEFORE}') AND NOT (LOWER(COALESCE(status,'')) = 'closed' AND UPPER(COALESCE(finding_type,'')) <> 'NCR' AND ${J('effectiveness_result').split(' AS')[0]} IS NULL)`
      : x === 'AUD' || x === 'TRN' ? `(plan_date IS NULL OR plan_date >= '${year}')` : MAIN_YEAR.includes(x) ? `(plan_date IS NULL OR plan_date >= '${year}') AND NOT ${ENDED}` : `NOT ${ENDED}`);
    const early = MAIN_YEAR.filter((x) => sees(u, x)), audits = codes.includes('AUD');
    const res = await run(env, [...codes.map((x): [string, unknown[]] => [`SELECT ${BASE}, process, report_no AS rep, ${fields} FROM records WHERE register='${x}' AND deleted=0${mine} AND ${left(x)} ORDER BY plan_date`, []]), ...early.map((x) => earlierSql(u, x, today)),
      ...(audits ? [[`SELECT UPPER(TRIM(report_no)) AS rep, COUNT(*) AS n FROM records WHERE ${FINDING_OPEN} AND report_no IS NOT NULL GROUP BY rep`, []] as [string, unknown[]]] : [])]);
    const openOf = new Map((audits ? res.at(-1)! : []).filter((r) => !isEmptyRef(r.rep)).map((r) => [r.rep, r.n])), items: PdcaItem[] = [];
    codes.forEach((x, i) => { for (const r of res[i]) {
      const p = pdcaOf(x, x === 'AUD' ? { ...r, open_findings: openOf.get(norm(r.rep)) || 0 } : r, today);
      if (p && p.step !== 'DONE') items.push({ id: r.id, register: x, no: r.no || '', text: r.text || '', step: p.step, waits: p.waits, won: r.won, process: r.process, track: trackOf(x, { primary: r.prim, won: r.won }) });
    } });
    return JSON.stringify({ today, items, earlier: res.slice(codes.length, codes.length + early.length).flat() });
  }, { parts: true });
});

// ---- quality calendar --------------------------------------------------------------------------------------
worklistRoutes.get('/calendar', async (c) => {
  const u = c.get('user'), year = Number(c.req.query('year') || qatarDay().slice(0, 4));
  if (!Number.isInteger(year) || year < 2015 || year > 2100) throw new HttpError(400, 'Choose a year between 2015 and 2100.');
  return cached(c.env, `worklist:calendar2:${year}${rightsKey(u)}`, async (env) => {
    const a = `${year}-01-01`, z = `${year}-12-31`, mine = projectSql(u), list: { k: string; sql: string; args: unknown[] }[] = [];
    const add = (code: string, date: string, done: string, extra = '', where = '') => { if (sees(u, code)) list.push({ k: code, sql: `SELECT ${BASE}, ${date} AS day, ${done} AS done, LOWER(COALESCE(status,'')) LIKE 'cancel%' AS off${extra} FROM records WHERE register='${code}' AND deleted=0${mine} AND ${where || `${date} BETWEEN ? AND ?`}`, args: where ? [] : [a, z] }); };
    for (const code of ['AUD', 'TRN']) add(code, 'COALESCE(actual_date, plan_date)', DONE);
    add('EVT', 'plan_date', ENDED, ', category'); add('MRM', 'COALESCE(actual_date, plan_date)', `(actual_date IS NOT NULL OR ${ENDED})`); add('MRA', 'due_date', ENDED);
    add('PCR', 'due_date', '0'); add('CRT', 'due_date', '0', `, client AS body, ${J('next_surveillance', 'sur')}, ${J('recert_due', 'rec')}`, '1=1');
    const docs = can(u, 'documents', 'view');
    if (docs) list.push({ k: 'DOC', sql: "SELECT id, doc_no AS no, title AS text, expiry_date AS exp, review_date AS rev FROM documents WHERE status <> 'Withdrawn' AND (expiry_date BETWEEN ?1 AND ?2 OR review_date BETWEEN ?1 AND ?2)", args: [a, z] });
    const res = await run(env, list.map((x) => [x.sql, x.args])), items: CalItem[] = [], held = new Set<string>(), certs = new Set<string>(), inYear = (d: string | null) => !!d && d >= a && d <= z;
    list.forEach((x, i) => { for (const r of res[i]) {
      if (x.k === 'DOC') {
        if (inYear(r.exp) && !certs.has(norm(r.no))) items.push({ date: r.exp, exact: true, kind: 'certificate', title: `${r.text} expires`, register: null, id: r.id, done: false, track: 'QMS', to: '/documents?tab=cert' });
        if (inYear(r.rev)) items.push({ date: r.rev, exact: true, kind: 'document', title: `Review ${r.no || r.text}`, register: null, id: r.id, done: false, track: 'QMS', to: '/documents' });
        continue;
      }
      const track = trackOf(x.k, { primary: r.prim, won: r.won }), put = (date: string | null, exact: boolean, kind: CalItem['kind'], title: string, done = false) => items.push({ date, exact, kind, title, register: x.k, id: r.id, done, track, to: open({ register: x.k, id: r.id }) });
      if (x.k === 'CRT') {
        const kind = /\bDNV\b/i.test(r.body || '') ? 'dnv' : 'certificate';
        if (!isEmptyRef(r.no)) certs.add(norm(r.no));
        for (const [v, word] of [[r.day, 'expires'], [r.sur, 'surveillance'], [r.rec, 'recertification']] as const) {
          if (isEmptyRef(v)) continue;
          const d = typedDate(v, toIsoDate);
          if (!d) put(null, false, kind, `${r.text}, ${word}: ${v}`); else if (inYear(d.date)) put(d.date, d.exact, kind, `${r.text}, ${word}`);
        }
        continue;
      }
      const day = toIsoDate(r.day), type = String(r.category || ''), mrm = x.k === 'MRM' || (x.k === 'EVT' && /management review|^mrm\b/i.test(type)), week = x.k === 'EVT' && /world quality week/i.test(type);
      if (!r.off && day && (mrm || week)) held.add(`${mrm ? 'mrm' : 'week'}${day.slice(0, 7)}`);
      if (r.off) continue;
      put(day, true, mrm ? 'mrm' : week ? 'week' : x.k === 'AUD' ? 'audit' : x.k === 'TRN' ? 'training' : x.k === 'MRA' ? 'action' : x.k === 'PCR' ? 'certificate' : 'event', x.k === 'AUD' || x.k === 'MRA' ? `${r.no || 'Audit'}${r.text ? ` · ${r.text}` : ''}` : x.k === 'MRM' ? r.no || 'MRM' : r.text || r.no || '', !!r.done);
    } });
    const today = qatarDay();
    for (const r of rhythm(year)) if ((r.kind !== 'mrm' && r.kind !== 'week') || !held.has(r.kind + r.date.slice(0, 7))) items.push({ ...r, register: null, id: null, done: false, track: 'QMS', to: r.kind === 'update' ? '/reports?tab=powerpoint' : r.kind === 'mrm' ? '/r/MRM' : r.kind === 'week' ? '/r/EVT' : '/documents' });
    items.sort((p, q) => ((p.date || '9') < (q.date || '9') ? -1 : (p.date || '9') > (q.date || '9') ? 1 : 0));
    return JSON.stringify({ today, year, items });
  }, { parts: true });
});

// ---- the audit behind a report number (short form of a finding) -----------------------------------------------
worklistRoutes.get('/audit', async (c) => {
  requirePerm(c, 'audits', 'view');
  const rep = norm(c.req.query('report'));
  if (isEmptyRef(rep)) return c.json({ matches: [] });
  const r = await c.env.DB.prepare(`SELECT id, ${J('primary', '"primary"')}, sub_category, ext_int, won, client, actual_date AS issue_date, ${J('auditor')} FROM records INDEXED BY ix_link_report WHERE register = 'AUD' AND register IN ('AUD','FND','CAI') AND UPPER(TRIM(report_no)) = ? AND +deleted = 0${projectSql(c.get('user'))} ORDER BY id LIMIT 20`).bind(rep).all();
  return c.json({ matches: r.results });
});

// The number an internal finding will get when it is saved now.
worklistRoutes.get('/finding-no', async (c) => {
  requirePerm(c, 'findings', 'create');
  const q = c.req.query(), d = { ext_int: 'INTERNAL', finding_type: q.type, report_no: q.report, issue_date: q.date };
  if (!givesNumber(d) || (!/^ncr$/i.test(q.type || '') && isEmptyRef(q.report))) return c.json({ value: '' });
  return c.json({ value: await findingNumber(c.env, d) });
});

// Registers offered by "+ Add": only those that have left Excel (setting app_master), so nothing is typed in two places.
worklistRoutes.get('/add', async (c) => {
  const s = await c.env.DB.prepare("SELECT value FROM settings WHERE key = 'app_master'").first<{ value: string }>();
  let on: unknown = []; try { on = JSON.parse(s?.value || '[]'); } catch { /* an unreadable setting offers nothing */ }
  return c.json({ registers: ADD_REGISTERS.filter((x) => Array.isArray(on) && on.includes(x) && can(c.get('user'), MODULE_OF_REGISTER[x], 'create')) });
});
