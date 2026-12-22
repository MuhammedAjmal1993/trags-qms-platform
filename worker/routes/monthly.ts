// Monthly QA/QC Report: draft, own words, and issued reports (which never change).
import { Hono } from 'hono';
import { type AppEnv, type Env, HttpError, requirePerm, logAudit } from '../lib';
import { cached } from '../cache';
import { putFile } from '../storage';
import { REPORT_REGISTERS, buildReport, checkCutoff, checkMonth, readBaseline, today } from '../monthly';
import { registerStates, type RegisterLine } from './syncreport';
import { monthlyDeck } from '../../shared/monthly-deck';
import { getConfigs } from '../lib';

export const monthlyRoutes = new Hono<AppEnv>();
const readTexts = async (env: Env, month: string) => Object.fromEntries((await env.DB.prepare('SELECT field, value FROM report_text WHERE month = ? ORDER BY field').bind(month).all<{ field: string; value: string }>()).results.map((r) => [r.field, r.value]));
const master = async (env: Env) => env.DB.prepare("SELECT r2_key, updated_at FROM templates WHERE code = 'MONTHLY' AND r2_key IS NOT NULL").first<{ r2_key: string; updated_at: string }>();

/** The registers behind the report, with the state of their last upload. */
async function sources(env: Env) {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'sync_report'").first<{ value: string }>();
  let lines: RegisterLine[] = []; try { lines = JSON.parse(row?.value || '{}').registers ?? []; } catch { /* no report yet */ }
  const states = new Map(registerStates(lines, today()).map((s) => [s.code, s])), cfg = await getConfigs(env);
  return REPORT_REGISTERS.map((code) => { const s = states.get(code); return { code, name: cfg.get(code)?.name ?? code, state: s?.state ?? 'No upload report', note: s?.note ?? '', newest: s?.newest ?? null, at: s?.at ?? null }; });
}

// Before "/:month": the word "issue" is not a month.
monthlyRoutes.get('/issue/:id', async (c) => {
  requirePerm(c, 'reports', 'view');
  const r = await c.env.DB.prepare('SELECT * FROM report_issue WHERE id = ?').bind(Number(c.req.param('id')) || 0).first<any>();
  if (!r) throw new HttpError(404, 'This issued report was not found.');
  return c.json({ id: r.id, month: r.month, issue_no: r.issue_no, cutoff: r.cutoff, issued_by: r.issued_by, issued_at: r.issued_at, template_rev: r.template_rev, file: r.r2_key, texts: JSON.parse(r.texts), report: { month: r.month, cutoff: r.cutoff, figures: JSON.parse(r.figures), ...JSON.parse(r.lists) } });
});
monthlyRoutes.post('/issue/:id/file', async (c) => {
  requirePerm(c, 'reports', 'approve');
  const id = Number(c.req.param('id')) || 0, r = await c.env.DB.prepare('SELECT month, issue_no, r2_key FROM report_issue WHERE id = ?').bind(id).first<any>();
  if (!r) throw new HttpError(404, 'This issued report was not found.');
  if (r.r2_key) throw new HttpError(409, 'The file of this issue is already stored.');
  const f = (await c.req.formData()).get('file') as unknown as File | null;
  if (!f || typeof f === 'string' || f.size > 20 * 1024 * 1024) throw new HttpError(400, 'A PowerPoint file of up to 20 MB is needed.');
  const key = `reports/${Date.now()}-TRAGS Monthly QA QC Report ${r.month} Issue ${r.issue_no}.pptx`;
  await putFile(c.env, key, await f.arrayBuffer(), 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
  await c.env.DB.prepare('UPDATE report_issue SET r2_key = ? WHERE id = ? AND r2_key IS NULL').bind(key, id).run();
  return c.json({ ok: true, file: key });
});

monthlyRoutes.get('/:month/issues', async (c) => {
  requirePerm(c, 'reports', 'view');
  return c.json((await c.env.DB.prepare('SELECT id, issue_no, cutoff, issued_by, issued_at, r2_key AS file FROM report_issue WHERE month = ? ORDER BY issue_no DESC').bind(checkMonth(c.req.param('month'))).all()).results);
});
monthlyRoutes.get('/:month', async (c) => {
  requirePerm(c, 'reports', 'view');
  const month = checkMonth(c.req.param('month')), cutoff = checkCutoff(c.req.query('cutoff'), month);
  return cached(c.env, `monthly:${month}:${cutoff}:${today()}`, async (env) => {
    const baseline = await readBaseline(env, month), m = await master(env);
    return JSON.stringify({ report: await buildReport(env, month, cutoff, baseline?.ids ?? null), texts: await readTexts(env, month), baseline: baseline && { count: baseline.ids.length, at: baseline.at }, sources: await sources(env), master: m && { file: m.r2_key, at: m.updated_at } });
  }, { parts: true });
});
monthlyRoutes.put('/:month/text', async (c) => {
  requirePerm(c, 'reports', 'edit');
  const month = checkMonth(c.req.param('month')), b = await c.req.json<{ field?: string; value?: string | null }>(), field = String(b.field ?? '');
  if (!/^(outcomes|highlights|lesson[12]|lessons\.k[234]|weld\.watch|nfi\.footprint|awards\.note)(\.|$)/.test(field) || field.length > 40) throw new HttpError(400, 'This text cannot be changed here. Figures come from the registers.');
  if (b.value === null || b.value === undefined) await c.env.DB.prepare('DELETE FROM report_text WHERE month = ? AND field = ?').bind(month, field).run();
  else await c.env.DB.prepare("INSERT INTO report_text (month, field, value, updated_by) VALUES (?,?,?,?) ON CONFLICT(month, field) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = datetime('now')").bind(month, field, String(b.value).slice(0, 600), c.get('user').id).run();
  return c.json({ ok: true });
});
monthlyRoutes.post('/:month/issue', async (c) => {
  requirePerm(c, 'reports', 'approve');
  const month = checkMonth(c.req.param('month')), b = await c.req.json<{ cutoff?: string }>(), cutoff = checkCutoff(b.cutoff, month);
  // Calculated again here: the figures of an issue come from the registers, not from the browser.
  const report = await buildReport(c.env, month, cutoff, (await readBaseline(c.env, month))?.ids ?? null);
  const texts = Object.fromEntries(monthlyDeck(report, await readTexts(c.env, month)).editable.map((e) => [e.key, e.value]));
  const { figures, lists, notes } = report, m = await master(c.env);
  const r = await c.env.DB.prepare('INSERT INTO report_issue (month, issue_no, cutoff, figures, lists, texts, template_rev, issued_by) SELECT ?1, COALESCE(MAX(issue_no),0)+1, ?2, ?3, ?4, ?5, ?6, ?7 FROM report_issue WHERE month = ?1 RETURNING id, issue_no')
    .bind(month, cutoff, JSON.stringify(figures), JSON.stringify({ lists, notes }), JSON.stringify(texts), m ? m.updated_at : 'standard', c.get('user').name).first<{ id: number; issue_no: number }>();
  await logAudit(c, 'report.issue', 'monthly', r!.id, { month, issue_no: r!.issue_no, cutoff });
  return c.json(r);
});
