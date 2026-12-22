// Register sync monitoring. The QA/QC PC reports the outcome of each run (authenticated by the sync key);
// an administrator sees it in Admin and can ask for a retry. The PC cannot be started from the website:
// a retry request is picked up by its next scheduled run.
import { Hono } from 'hono';
import { type AppEnv, type Env, HttpError, getConfigs, requirePerm, logAudit, sha256 } from '../lib';
import { READ_LIMIT, READ_WARNING, readUsage } from '../usage';

export interface RunResult { file: string; code: string; status: 'synced' | 'ok' | 'held' | 'paused' | 'error' | 'warning'; message: string }
/** One line per register: what is on the website and how recent it is. */
export interface RegisterLine { file: string; code: string; at: string | null; result: string; newest: string | null; rows: number | null; leftOut: number | null; monthly: boolean; fileTime: string | null; copy: 'ok' | 'kept' | 'failed' }
interface Report { startedAt: string; finishedAt: string; results: RunResult[]; registers?: RegisterLine[]; fatal?: string }
interface Retry { at: string; by: string }

const STALE_HOURS = 26; // the PC runs daily at 1:00 PM

// A daily register without a new entry for more than 30 days, or a monthly one for more than 45, is marked Old.
const OLD_AFTER = { daily: 30, monthly: 45 };
const day = (iso: string) => { const [y, m, d] = iso.slice(0, 10).split('-'); return `${d}-${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m - 1]}-${y}`; };
export type RegisterState = 'Up to date' | 'Old' | 'Newer copy on the PC' | 'Failed' | 'Held' | 'Not uploaded yet';
export function registerStates(lines: RegisterLine[], today: string): (RegisterLine & { state: RegisterState; note: string })[] {
  return lines.map((l) => {
    const is = (state: RegisterState, note = '') => ({ ...l, state, note });
    if (l.result === 'failed') return is('Failed', 'The last upload failed. It is tried again at the next run.');
    if (l.copy === 'failed') return is('Failed', 'The file could not be copied from the server.');
    if (l.result === 'held') return is('Held', 'Held back, nothing was written. See the message of the last run.');
    if (l.copy === 'kept') return is('Newer copy on the PC', 'The file on this PC is newer than the server copy. Save it on the server.');
    if (!l.at) return is('Not uploaded yet');
    const age = l.newest ? (Date.parse(today) - Date.parse(l.newest)) / 86400000 : 0;
    if (age > (l.monthly ? OLD_AFTER.monthly : OLD_AFTER.daily)) return is('Old', `No new entries since ${day(l.newest!)}`);
    return is('Up to date');
  });
}

async function read<T>(env: Env, key: string): Promise<T | null> {
  const r = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first<{ value: string }>();
  try { return r?.value ? JSON.parse(r.value) as T : null; } catch { return null; }
}
const write = (env: Env, key: string, value: unknown) =>
  env.DB.prepare('INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(key, JSON.stringify(value)).run();

// ---- called by the PC script ----
export const syncReportRoutes = new Hono<AppEnv>();
syncReportRoutes.use('*', async (c, next) => {
  const key = c.req.header('x-sync-key') || '';
  const row = await c.env.DB.prepare("SELECT value FROM settings WHERE key = 'sync_key_hash'").first<{ value: string }>();
  // Both sides are SHA-256 digests, so a plain comparison leaks nothing about the key itself.
  if (!row?.value || key.length < 32 || (await sha256(key)) !== row.value) throw new HttpError(401, 'Invalid sync key.');
  await next();
});
syncReportRoutes.get('/pending', async (c) => {
  const [retry, report] = [await read<Retry>(c.env, 'sync_retry'), await read<Report>(c.env, 'sync_report')];
  return c.json({ retry: !!retry && (!report || retry.at > report.finishedAt) });
});
syncReportRoutes.post('/', async (c) => {
  const b = await c.req.json<Partial<Report>>();
  const text = (v: unknown, n: number) => String(v ?? '').slice(0, n);
  const iso = (v: unknown) => (/^\d{4}-\d\d-\d\d/.test(String(v ?? '')) ? String(v).slice(0, 30) : null);
  const report: Report = {
    startedAt: text(b.startedAt, 30),
    finishedAt: new Date().toISOString(),
    results: (Array.isArray(b.results) ? b.results : []).slice(0, 40).map((r) => ({ file: text(r.file, 120), code: text(r.code, 8), status: r.status, message: text(r.message, 400) })),
    registers: (Array.isArray(b.registers) ? b.registers : []).slice(0, 60).map((r) => ({
      file: text(r.file, 120), code: text(r.code, 8), at: iso(r.at), result: text(r.result, 60), newest: iso(r.newest)?.slice(0, 10) ?? null, rows: Number.isFinite(r.rows) ? Number(r.rows) : null, leftOut: Number.isFinite(r.leftOut) ? Number(r.leftOut) : null,
      monthly: !!r.monthly, fileTime: iso(r.fileTime), copy: r.copy === 'kept' || r.copy === 'failed' ? r.copy : 'ok',
    })),
    ...(b.fatal ? { fatal: text(b.fatal, 400) } : {}),
  };
  await write(c.env, 'sync_report', report);
  return c.json({ ok: true });
});

// ---- Admin panel ----
export const syncAdminRoutes = new Hono<AppEnv>();
/** What needs action, in words, for the home page. A register that is only old is not an alarm. */
syncAdminRoutes.get('/sync-warning', async (c) => {
  requirePerm(c, 'admin', 'view');
  const [report, usage, cfg] = [await read<Report>(c.env, 'sync_report'), await readUsage(c.env), await getConfigs(c.env)], warnings: string[] = [];
  if (usage.read > READ_WARNING) warnings.push(`The website has read ${usage.read.toLocaleString('en-US')} database rows today. At ${READ_LIMIT.toLocaleString('en-US')} it stops until 03:00.`);
  if (report?.fatal) warnings.push(`The last register sync stopped: ${report.fatal}`);
  else if (report && Date.now() - Date.parse(report.finishedAt) > STALE_HOURS * 3600000) warnings.push(`No register sync for more than ${STALE_HOURS} hours. Check that the QA/QC PC is on and signed in.`);
  for (const s of registerStates(report?.registers ?? [], new Date().toISOString().slice(0, 10))) if (['Failed', 'Held', 'Newer copy on the PC'].includes(s.state)) warnings.push(`${cfg.get(s.code)?.name ?? s.file}: ${s.note}`);
  return c.json({ warnings });
});
syncAdminRoutes.get('/sync-status', async (c) => {
  requirePerm(c, 'admin', 'view');
  const [report, retry] = [await read<Report>(c.env, 'sync_report'), await read<Retry>(c.env, 'sync_retry')];
  const enabled = !!(await c.env.DB.prepare("SELECT 1 AS x FROM settings WHERE key = 'sync_key_hash'").first());
  const last = await c.env.DB.prepare("SELECT at, entity, detail FROM (SELECT * FROM audit_log ORDER BY id DESC LIMIT 400) WHERE action = 'sync.bulk' LIMIT 1").first<{ at: string; entity: string }>();
  const lastUpload = last ? { at: `${last.at.replace(' ', 'T')}Z`, register: last.entity } : null;
  const waiting = !!retry && (!report || retry.at > report.finishedAt);
  const problems = report && !waiting ? report.results.filter((r) => ['error', 'held', 'paused', 'warning'].includes(r.status)) : [];
  const stale = !!report && Date.now() - Date.parse(report.finishedAt) > STALE_HOURS * 3600000;
  let state: 'Success' | 'Warning' | 'Failed' | 'Waiting' | 'Off';
  let note = '';
  if (!enabled) { state = 'Off'; note = 'No sync key. Create one below to switch the sync on.'; }
  else if (waiting) { state = 'Waiting'; note = `Retry requested by ${retry!.by}. Errors are cleared; the PC checks the files again at its next 1:00 PM run.`; }
  else if (!report) { state = 'Waiting'; note = 'No run report received yet. The first one arrives after the next 1:00 PM run.'; }
  else if (report.fatal || problems.some((r) => r.status === 'error')) { state = 'Failed'; note = report.fatal || 'One or more register files failed.'; }
  else if (stale) { state = 'Warning'; note = `No run for more than ${STALE_HOURS} hours. Check that the QA/QC PC is on and signed in.`; }
  else if (problems.length) { state = 'Warning'; note = 'The run finished, but some files need attention.'; }
  else { state = 'Success'; note = 'The last run finished without problems.'; }
  const cfg = await getConfigs(c.env);
  const registers = registerStates(report?.registers ?? [], new Date().toISOString().slice(0, 10)).map((r) => ({ ...r, name: cfg.get(r.code)?.name ?? r.file }));
  const inSync = new Set(registers.map((r) => r.code)), outside = [...cfg.values()].filter((r) => !inSync.has(r.code)).map((r) => ({ code: r.code, name: r.name }));
  const usage = { ...(await readUsage(c.env)), limit: READ_LIMIT, warnAt: READ_WARNING };
  return c.json({ registers, outside, usage, state, note, lastRun: report?.finishedAt ?? null, lastUpload, problems, results: waiting ? [] : report?.results ?? [], retry: waiting ? retry : null });
});
syncAdminRoutes.post('/sync-fix', async (c) => {
  requirePerm(c, 'admin', 'edit');
  const retry: Retry = { at: new Date().toISOString(), by: c.get('user').name };
  await write(c.env, 'sync_retry', retry);
  await logAudit(c, 'sync.retry', 'sync', null, retry);
  return c.json({ ok: true });
});
