// Register sync monitoring. The QA/QC PC reports the outcome of each run (authenticated by the sync key);
// an administrator sees it in Admin and can ask for a retry. The PC cannot be started from the website:
// a retry request is picked up by its next scheduled run.
import { Hono } from 'hono';
import { type AppEnv, type Env, HttpError, requirePerm, logAudit, sha256 } from '../lib';

export interface RunResult { file: string; code: string; status: 'synced' | 'ok' | 'held' | 'paused' | 'error' | 'warning'; message: string }
interface Report { startedAt: string; finishedAt: string; results: RunResult[]; fatal?: string }
interface Retry { at: string; by: string }

const STALE_HOURS = 26; // the PC runs daily at 1:00 PM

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
  const report: Report = {
    startedAt: text(b.startedAt, 30),
    finishedAt: new Date().toISOString(),
    results: (Array.isArray(b.results) ? b.results : []).slice(0, 40).map((r) => ({ file: text(r.file, 120), code: text(r.code, 8), status: r.status, message: text(r.message, 400) })),
    ...(b.fatal ? { fatal: text(b.fatal, 400) } : {}),
  };
  await write(c.env, 'sync_report', report);
  return c.json({ ok: true });
});

// ---- Admin panel ----
export const syncAdminRoutes = new Hono<AppEnv>();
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
  return c.json({ state, note, lastRun: report?.finishedAt ?? null, lastUpload, problems, results: waiting ? [] : report?.results ?? [], retry: waiting ? retry : null });
});
syncAdminRoutes.post('/sync-fix', async (c) => {
  requirePerm(c, 'admin', 'edit');
  const retry: Retry = { at: new Date().toISOString(), by: c.get('user').name };
  await write(c.env, 'sync_retry', retry);
  await logAudit(c, 'sync.retry', 'sync', null, retry);
  return c.json({ ok: true });
});
