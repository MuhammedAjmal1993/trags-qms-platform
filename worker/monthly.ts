// Monthly QA/QC Report: reads the records it needs and calculates the figures (shared/monthly.ts).
import { type Env, HttpError } from './lib';
import { bumpVersion } from './cache';
import { addMonths, monthlyReport, type MonthlyInput, type MonthlyReport } from '../shared/monthly';

export const REPORT_REGISTERS = ['AUD', 'FND', 'TRN', 'NFI', 'RFI', 'WRR', 'CFB', 'AWD', 'LLR'] as const;
/** Today's date in Qatar (UTC+3, no summer time). */
export const today = (now = new Date()) => new Date(now.getTime() + 3 * 3600000).toISOString().slice(0, 10);

export function checkMonth(m: string): string {
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(m)) throw new HttpError(400, 'Choose a month, for example 2026-11.');
  return m;
}
export function checkCutoff(v: unknown, month: string): string {
  const d = String(v || today()), t = new Date(`${d}T00:00:00Z`);
  if (!/^\d{4}-\d\d-\d\d$/.test(d) || Number.isNaN(t.getTime()) || t.toISOString().slice(0, 10) !== d) throw new HttpError(400, 'The cut-off date is not a valid date.');
  if (d < `${month}-01`) throw new HttpError(400, 'The cut-off date is before the report month.');
  return d;
}

export interface Baseline { ids: number[]; at: string }
export async function readBaseline(env: Env, month: string): Promise<Baseline | null> {
  const r = await env.DB.prepare('SELECT items, created_at FROM report_baseline WHERE month = ?').bind(month).first<{ items: string; created_at: string }>();
  return r ? { ids: JSON.parse(r.items), at: r.created_at } : null;
}
/** Saves which audits and trainings are planned for the month. Runs with the background job; writes once, in the first three days. */
export async function savePlanBaseline(env: Env, now = new Date()): Promise<void> {
  const day = today(now), month = day.slice(0, 7);
  if (Number(day.slice(8)) > 3) return;
  if (await env.DB.prepare('SELECT 1 AS x FROM report_baseline WHERE month = ?').bind(month).first()) return;
  const r = await env.DB.prepare("SELECT id FROM records WHERE register IN ('AUD','TRN') AND deleted = 0 AND plan_date BETWEEN ? AND ? AND LOWER(COALESCE(status,'')) NOT LIKE 'cancel%'").bind(`${month}-01`, `${month}-31`).all<{ id: number }>();
  await env.DB.prepare('INSERT OR IGNORE INTO report_baseline (month, items) VALUES (?,?)').bind(month, JSON.stringify(r.results.map((x) => x.id))).run();
  await bumpVersion(env);
}

const J = (k: string, as = k) => `json_extract(data,'$.${k}') AS ${as}`;
/** Reads only the rows and columns the report needs, in one batch. RFI and welding come as sums per month. */
export async function buildReport(env: Env, month: string, cutoff: string, baseline: number[] | null): Promise<MonthlyReport> {
  const year = month.slice(0, 4), jan = `${year}-01-01`, dec = `${year}-12-31`, a = `${month}-01`, z = `${month}-31`;
  const S = (code: string, cols: string, where: string, ...args: unknown[]) => env.DB.prepare(`SELECT ${cols} FROM records WHERE register = '${code}' AND deleted = 0 AND (${where})`).bind(...args);
  const either = '(plan_date BETWEEN ? AND ?) OR (actual_date BETWEEN ? AND ?) OR id IN (SELECT value FROM json_each(?))', ids = JSON.stringify(baseline ?? []);
  const sum = (k: string, as: string) => `SUM(CAST(${`json_extract(data,'$.${k}')`} AS REAL)) AS ${as}`;
  const res = await env.DB.batch([
    S('AUD', 'id, uid, report_no, sub_category, process, plan_date, actual_date, status', either, a, z, a, z, ids),
    S('FND', 'id, sub_category, finding_type, criticality, process, status, plan_date AS issue_date, close_date AS closeout_date', 'plan_date BETWEEN ? AND ?', `${addMonths(month, -5)}-01`, z),
    S('TRN', `id, process, status, plan_date, actual_date, ${['participants', 'subject', 'conducted_by', 'location'].map((k) => J(k)).join(', ')}`, either, a, z, a, z, ids),
    S('CFB', `id, sub_category, client, report_no, plan_date AS id_date, ${J('description')}`, 'plan_date BETWEEN ? AND ?', jan, dec),
    S('NFI', `id, won, status, sub_category AS tpi_status, plan_date AS nfi_received, due_date AS required_date, actual_date, ${J('location')}`, 'plan_date BETWEEN ? AND ? OR actual_date BETWEEN ? AND ? OR due_date BETWEEN ? AND ?', jan, dec, a, z, a, z),
    S('LLR', `id, status, process, plan_date AS date, ${['description', 'situation', 'action', 'issues', 'discipline'].map((k) => J(k)).join(', ')}`, 'plan_date BETWEEN ? AND ?', jan, dec),
    S('AWD', `id, category AS award, plan_date AS date, process AS site, status, ${['winner', 'welder_id', 'total'].map((k) => J(k)).join(', ')}`, 'plan_date BETWEEN ? AND ?', `${Number(year) - 1}-01-01`, dec),
    S('WRR', `substr(actual_date,1,7) AS m, process AS site, ${sum('joints_welded', 'joints')}, ${sum('inch_dia', 'inch')}, ${sum('joints_rt', 'rt')}, ${sum('joints_acc', 'acc')}, ${sum('films_rt', 'films')}, ${sum('films_rej', 'rej')}, ${sum('circumference', 'circ')}, ${sum('repair_length', 'rep')}`, 'actual_date BETWEEN ? AND ?) GROUP BY m, (site', `${Number(year) - 1}-01-01`, z < cutoff ? z : cutoff),
    S('RFI', 'substr(plan_date,1,7) AS m, process AS discipline, status, COUNT(*) AS n', 'plan_date BETWEEN ? AND ?) GROUP BY m, discipline, (status', jan, z < cutoff ? z : cutoff),
  ]);
  const [AUD, FND, TRN, CFB, NFI, LLR, AWD, WRR, RFI] = res.map((r) => r.results as any[]);
  return monthlyReport({ month, cutoff, baseline, rows: { AUD, FND, TRN, CFB, NFI, LLR, AWD, WRR, RFI } as MonthlyInput['rows'] });
}
