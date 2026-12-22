// Figures of the Monthly QA/QC Report, calculated from the registers. No database or screen code here.
// Rules agreed with QA/QC (design section 17.3):
// - Counting stops at the cut-off date, so an issued report can be repeated.
// - A register without rows for the month shows its latest month and says so. A missing figure is null, never 0%.
import { toIsoDate } from './logic';

export type Row = Record<string, any>;
export interface WeldSum { m: string; site: string | null; joints: number; inch: number; rt: number; acc: number; films: number; rej: number; circ: number; rep: number }
export interface RfiSum { m: string; discipline: string | null; status: string | null; n: number }
export interface MonthlyInput {
  month: string;              // YYYY-MM
  cutoff: string;             // YYYY-MM-DD
  baseline: number[] | null;  // ids of the audits and trainings planned for the month, saved on the 1st
  rows: { AUD: Row[]; FND: Row[]; TRN: Row[]; CFB: Row[]; NFI: Row[]; LLR: Row[]; AWD: Row[]; WRR: WeldSum[]; RFI: RfiSum[] }; // WRR and RFI: sums per month
}
/** ids: the records behind the figure. period: the month the figure is from, when that can differ from the report month. */
export interface Fig { value: number | null; register: string; ids: number[]; period?: string }
export interface Item { label: string; value: number; of?: number; sub?: string; ref?: string; parts?: number[]; rate?: number | null; id?: number; kind?: string; inch?: number; texts?: string[] }
export interface Note { register: string; text: string }
export interface MonthlyReport { month: string; cutoff: string; figures: Record<string, Fig>; lists: Record<string, Item[]>; notes: Note[] }

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const shortMonth = (m: string) => MON[Number(m.slice(5, 7)) - 1];
export const longMonth = (m: string) => `${MONTH[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
export const addMonths = (m: string, n: number) => { const t = Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1 + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; };

const str = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim();
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const ratio = (a: number, b: number) => (b ? a / b : null);
const sum = <T>(l: T[], f: (x: T) => number) => l.reduce((t, x) => t + f(x), 0);
const same = (s: unknown) => str(s).toLowerCase().replace(/[^a-z0-9]/g, '');

/** NCR, OBS, AFI (areas for improvement and opportunities for improvement) or other. */
export function findingKind(v: unknown): 'NCR' | 'OBS' | 'AFI' | '' {
  const s = same(v);
  if (/^(ncr|nonconform|car)/.test(s)) return 'NCR';
  if (/^obs/.test(s)) return 'OBS';
  if (/^(afi|ofi|areaforimp|opportunit)/.test(s)) return 'AFI';
  return '';
}
const auditKind = (v: unknown) => { const s = same(v); return s.startsWith('surv') ? 'surveillance' : s === 'qwa' ? 'qwa' : s === 'audit' ? 'audit' : 'other'; };
const SHORT: Record<string, string> = { qaqcquality: 'QA/QC', materialcontrol: 'Material Ctrl', documentcontrol: 'Document Control', tragssecurityservices: 'TRAGS Security' };
export const shortName = (v: unknown) => SHORT[same(v)] ?? (str(v).replace(/_/g, ' ') || 'Not given');

/** Groups rows by a name; spellings that differ only in capitals or punctuation are one group, shown in the most used spelling. */
function group<T>(rows: T[], name: (r: T) => unknown, weight: (r: T) => number = () => 1, blank = 'Not given') {
  const m = new Map<string, { rows: T[]; n: number; names: Map<string, number> }>();
  for (const r of rows) {
    const label = str(name(r)) || blank, k = same(label);
    const g = m.get(k) ?? { rows: [] as T[], n: 0, names: new Map() };
    g.rows.push(r); g.n += weight(r); g.names.set(label, (g.names.get(label) ?? 0) + 1); m.set(k, g);
  }
  return [...m.values()].map((g) => ({ label: [...g.names].sort((a, b) => b[1] - a[1])[0][0], value: g.n, rows: g.rows })).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
}
/** The first max-1 items, and the rest together as "Other (n)". */
function top(items: Item[], max: number): Item[] {
  if (items.length <= max) return items;
  const rest = items.slice(max - 1);
  return [...items.slice(0, max - 1), { label: `Other (${rest.length})`, value: sum(rest, (x) => x.value), ...(rest[0].of !== undefined ? { of: sum(rest, (x) => x.of ?? 0) } : {}) }];
}

export function monthlyReport(input: MonthlyInput): MonthlyReport {
  const { month, cutoff, rows } = input;
  const year = month.slice(0, 4), last = addMonths(month, -1);
  const figures: Record<string, Fig> = {}, lists: Record<string, Item[]> = {}, notes: Note[] = [];
  const fig = (k: string, register: string, value: number | null, from: Row[] = [], period?: string) => { figures[k] = { value, register, ids: from.map((r) => r.id).filter((x) => typeof x === 'number'), ...(period ? { period } : {}) }; };
  const count = (k: string, register: string, from: Row[], period?: string) => fig(k, register, from.length, from, period);
  const day = (v: unknown) => toIsoDate(v) ?? '';
  const inMonth = (v: unknown, m = month) => { const d = day(v); return d.startsWith(m) && d <= cutoff; };
  const inYear = (v: unknown) => { const d = day(v); return d.startsWith(year) && d.slice(0, 7) <= month && d <= cutoff; };
  const planned = new Set(input.baseline ?? []);
  const cancelled = (r: Row) => /^cancel/i.test(str(r.status));

  // ---- Audits, surveillances, walkabouts ----
  // Planned = held in the month + in the plan and still open, as in the issued reports (17 = 10 held + 7 deferred).
  // An activity held before the month belongs to the earlier month; one held from an older plan counts as added.
  const notHeld = (r: Row) => !day(r.actual_date) || day(r.actual_date).slice(0, 7) > month || day(r.actual_date) > cutoff;
  const open = (r: Row) => (day(r.plan_date).startsWith(month) || planned.has(r.id)) && notHeld(r);
  const inPlan = (r: Row) => !cancelled(r) && (inMonth(r.actual_date) || open(r));
  const aPlan = rows.AUD.filter(inPlan), aDone = rows.AUD.filter((r) => !cancelled(r) && inMonth(r.actual_date));
  count('audits.planned', 'AUD', aPlan); count('audits.conducted', 'AUD', aDone); count('audits.pending', 'AUD', aPlan.filter(notHeld));
  fig('audits.completion', 'AUD', ratio(aDone.length, aPlan.length), aDone);
  for (const k of ['surveillance', 'audit', 'qwa', 'other']) {
    count(`audits.${k}.planned`, 'AUD', aPlan.filter((r) => auditKind(r.sub_category) === k));
    count(`audits.${k}.conducted`, 'AUD', aDone.filter((r) => auditKind(r.sub_category) === k));
  }
  lists.conducted = [...aDone].sort((a, b) => ['audit', 'qwa', 'surveillance', 'other'].indexOf(auditKind(a.sub_category)) - ['audit', 'qwa', 'surveillance', 'other'].indexOf(auditKind(b.sub_category)) || day(a.actual_date).localeCompare(day(b.actual_date)))
    .map((r) => ({ label: str(r.report_no) || str(r.uid), value: 1, sub: `${str(r.sub_category)}: ${shortName(r.process)}`, ref: day(r.actual_date), kind: auditKind(r.sub_category), texts: [shortName(r.process)], id: r.id }));

  // ---- Findings ----
  const f = rows.FND.filter((r) => inMonth(r.issue_date));
  const kind = (r: Row) => findingKind(r.finding_type);
  const closed = (r: Row) => /^closed/i.test(str(r.status)) && (!day(r.closeout_date) || day(r.closeout_date) <= cutoff);
  const parts = (l: Row[]) => (['NCR', 'OBS', 'AFI'] as const).map((k) => l.filter((r) => kind(r) === k).length);
  const isAudit = (r: Row) => auditKind(r.sub_category) === 'audit';
  count('findings.total', 'FND', f);
  for (const k of ['NCR', 'OBS', 'AFI'] as const) {
    count(`findings.${k.toLowerCase()}`, 'FND', f.filter((r) => kind(r) === k));
    count(`findings.audit.${k.toLowerCase()}`, 'FND', f.filter((r) => kind(r) === k && isAudit(r)));
    count(`findings.operational.${k.toLowerCase()}`, 'FND', f.filter((r) => kind(r) === k && !isAudit(r)));
  }
  count('findings.audit', 'FND', f.filter(isAudit)); count('findings.operational', 'FND', f.filter((r) => !isAudit(r)));
  count('findings.closed', 'FND', f.filter(closed)); count('findings.open', 'FND', f.filter((r) => !closed(r)));
  count('findings.audit.closed', 'FND', f.filter((r) => isAudit(r) && closed(r))); count('findings.operational.closed', 'FND', f.filter((r) => !isAudit(r) && closed(r)));
  count('findings.ncr.closed', 'FND', f.filter((r) => kind(r) === 'NCR' && closed(r)));
  fig('findings.closure', 'FND', ratio(f.filter(closed).length, f.length), f.filter(closed));
  for (const k of ['High', 'Medium', 'Low']) count(`findings.${k.toLowerCase()}`, 'FND', f.filter((r) => same(r.criticality) === k.toLowerCase()));
  const source = (name: string, l: Row[]): Item => ({ label: name, value: l.length, parts: parts(l) });
  lists.sources = [source('Audit-specific', f.filter(isAudit)), source('Surveillance', f.filter((r) => auditKind(r.sub_category) === 'surveillance')), source('QWA', f.filter((r) => auditKind(r.sub_category) === 'qwa')),
    source('Inspection', f.filter((r) => auditKind(r.sub_category) === 'other'))];
  const serious = f.filter((r) => kind(r) === 'NCR' || kind(r) === 'OBS');
  lists.functions = top(group(serious, (r) => r.process).map((g) => ({ label: shortName(g.label), value: g.value })), 5);
  const issued = (m: string) => rows.FND.filter((r) => inMonth(r.issue_date, m) && (kind(r) === 'NCR' || kind(r) === 'OBS'));
  lists.trend = [-5, -4, -3, -2, -1, 0].map((n) => addMonths(month, n)).map((m) => ({ label: shortMonth(m), value: issued(m).length, ref: m }));
  const before = lists.trend[4].value;
  fig('findings.change', 'FND', before ? (lists.trend[5].value - before) / before : null, issued(last));

  // ---- Training ----
  const tPlan = rows.TRN.filter(inPlan);
  const tDone = rows.TRN.filter((r) => !cancelled(r) && inMonth(r.actual_date));
  const people = sum(tDone, (r) => num(r.participants));
  count('training.planned', 'TRN', tPlan); count('training.held', 'TRN', tDone); count('training.pending', 'TRN', tPlan.filter(notHeld));
  fig('training.completion', 'TRN', ratio(tDone.length, tPlan.length), tDone);
  fig('training.people', 'TRN', people, tDone); fig('training.average', 'TRN', ratio(people, tDone.length), tDone);
  // Sessions held whose record is also marked as conducted.
  const recorded = tDone.filter((r) => /^(conduct|complet|closed|held|done)/i.test(str(r.status)));
  count('training.recorded', 'TRN', recorded); fig('training.delivered', 'TRN', ratio(recorded.length, tDone.length), recorded);
  const functions = group(tDone, (r) => r.process, (r) => num(r.participants));
  fig('training.functions', 'TRN', functions.length, tDone);
  lists.sessions = [...tDone].sort((a, b) => num(b.participants) - num(a.participants) || day(a.actual_date).localeCompare(day(b.actual_date)))
    .map((r) => ({ label: str(r.subject), value: num(r.participants), sub: [str(r.conducted_by), str(r.location)].filter(Boolean).join(' · '), ref: day(r.actual_date), id: r.id }));
  lists.departments = top(functions.map((g) => ({ label: shortName(g.label), value: g.value })), 4);

  // ---- Source inspection (NFI) ----
  const nRaised = rows.NFI.filter((r) => inMonth(r.nfi_received)), nYear = rows.NFI.filter((r) => inYear(r.nfi_received) && !/^(cancel|reject)/i.test(str(r.status)));
  const nIns = rows.NFI.filter((r) => !cancelled(r) && inMonth(day(r.actual_date) || r.required_date)), nClosed = (r: Row) => /^closed/i.test(str(r.status));
  const inspected = nIns.filter((r) => /^complet/i.test(str(r.tpi_status)));
  count('nfi.raised', 'NFI', nRaised); count('nfi.raised_closed', 'NFI', nRaised.filter(nClosed)); count('nfi.inspections', 'NFI', nIns); count('nfi.inspected', 'NFI', inspected);
  count('nfi.year_closed', 'NFI', nYear.filter(nClosed)); count('nfi.year_total', 'NFI', nYear); fig('nfi.closure', 'NFI', ratio(nYear.filter(nClosed).length, nYear.length), nYear);
  lists.nfi_places = group([...nRaised, ...nIns.filter((r) => !nRaised.includes(r))], (r) => r.location).map((g) => ({ label: g.label, value: g.value }));
  lists.nfi_wons = group(nRaised, (r) => r.won).map((g) => ({ label: g.label, value: g.value }));

  // ---- Registers that may be a month or more behind: the latest month that has rows ----
  const pending = `${shortMonth(month)} pending`;
  const latest = (months: string[]) => months.filter((m) => m && m <= month && m <= cutoff.slice(0, 7)).sort().pop();

  // RFI: year to date
  const rYear = rows.RFI.filter((r) => str(r.m).startsWith(year) && r.m <= month), rTo = latest(rYear.map((r) => r.m)), rAll = sum(rYear, (r) => num(r.n));
  const rStatus = (re: RegExp) => sum(rYear.filter((r) => re.test(str(r.status))), (r) => num(r.n));
  const rFig = (k: string, value: number | null) => fig(k, 'RFI', rTo ? value : null, [], rTo);
  rFig('rfi.ytd', rAll); rFig('rfi.approved', ratio(rStatus(/^(approved|awc)/i), rAll)); rFig('rfi.rejected', ratio(rStatus(/^reject/i), rAll)); rFig('rfi.rejected_count', rStatus(/^reject/i));
  const discipline = (v: unknown) => { const s = same(v); return /^(ei|electrical|instrument)/.test(s) ? 'E&I' : /^(mechanical|civil|painting)/.test(s) ? str(v)[0].toUpperCase() + str(v).slice(1).toLowerCase() : 'Others'; };
  lists.disciplines = group(rYear, (r) => discipline(r.discipline), (r) => num(r.n)).map((g) => ({ label: g.label, value: g.value })).sort((a, b) => Number(a.label === 'Others') - Number(b.label === 'Others') || b.value - a.value);
  if (rTo && rTo < month) notes.push({ register: 'RFI', text: `RFI: Jan–${shortMonth(rTo)} · ${pending}` });
  if (!rTo) notes.push({ register: 'RFI', text: `RFI: no data for ${year}` });

  // Welding: month and year to date
  const wTo = latest(rows.WRR.map((r) => r.m)), wMonth = rows.WRR.filter((r) => r.m === wTo), wYear = rows.WRR.filter((r) => wTo && r.m.startsWith(wTo.slice(0, 4)) && r.m <= wTo);
  const weld = (l: WeldSum[]) => ({ joints: sum(l, (r) => num(r.joints)), inch: sum(l, (r) => num(r.inch)), rt: sum(l, (r) => num(r.rt)), acc: sum(l, (r) => num(r.acc)), films: sum(l, (r) => num(r.films)), rej: sum(l, (r) => num(r.rej)), circ: sum(l, (r) => num(r.circ)), rep: sum(l, (r) => num(r.rep)) });
  const jointRate = (x: { rt: number; acc: number }) => ratio(x.rt - x.acc, x.rt);
  const a = weld(wMonth), y = weld(wYear);
  const wFig = (k: string, value: number | null) => fig(k, 'WRR', wTo ? value : null, [], wTo);
  wFig('weld.joints', a.joints); wFig('weld.inch', a.inch); wFig('weld.rt', a.rt); wFig('weld.accepted', a.acc); wFig('weld.rejected', a.rt - a.acc); wFig('weld.films', a.films); wFig('weld.films_rejected', a.rej);
  wFig('weld.film_rate', ratio(a.rej, a.films)); wFig('weld.joint_rate', jointRate(a)); wFig('weld.linear_rate', ratio(a.rep, a.circ)); wFig('weld.repair_length', a.rep); wFig('weld.circumference', a.circ);
  wFig('weld.ytd_joints', y.joints); wFig('weld.ytd_rt', y.rt); wFig('weld.ytd_rate', jointRate(y));
  const wSites = group(wMonth, (r) => r.site, (r) => num(r.joints), 'Site not given').map((g) => { const x = weld(g.rows); return { label: g.label, value: g.value, of: x.rt, rate: jointRate(x), inch: x.inch, parts: [x.rt - x.acc, x.rt] }; });
  lists.sites = wSites;
  lists.reject_sites = wSites.filter((s) => s.parts[0] > 0).sort((p, q) => q.parts[0] - p.parts[0] || q.rate! - p.rate!);
  if (wTo && wTo < month) notes.push({ register: 'WRR', text: `Data period: ${longMonth(wTo)} · ${pending}` });
  if (!wTo) notes.push({ register: 'WRR', text: 'No welding data' });

  // ---- Customer feedback ----
  const fbKind = (r: Row) => { const s = same(r.sub_category); return /claim|complaint|warranty/.test(s) ? 'claims' : /survey/.test(s) ? 'surveys' : /achieve/.test(s) ? 'achievements' : 'appreciations'; };
  const cYear = rows.CFB.filter((r) => inYear(r.id_date)), cMonth = cYear.filter((r) => inMonth(r.id_date));
  count('feedback.month', 'CFB', cMonth.filter((r) => fbKind(r) === 'achievements')); count('feedback.month_all', 'CFB', cMonth);
  count('feedback.positive', 'CFB', cYear.filter((r) => fbKind(r) !== 'claims')); count('feedback.surveys', 'CFB', cYear.filter((r) => fbKind(r) === 'surveys'));
  count('feedback.month_surveys', 'CFB', cMonth.filter((r) => fbKind(r) === 'surveys')); count('feedback.claims', 'CFB', cMonth.filter((r) => fbKind(r) === 'claims'));
  count('feedback.appreciations', 'CFB', cYear.filter((r) => fbKind(r) === 'appreciations')); count('feedback.achievements', 'CFB', cYear.filter((r) => fbKind(r) === 'achievements'));
  lists.feedback = [['Email appreciations', 'appreciations'], ['Achievements', 'achievements'], ['Satisfaction surveys', 'surveys']].map(([label, k]) => ({ label, value: cYear.filter((r) => fbKind(r) === k).length }));
  lists.highlights = cMonth.map((r) => ({ label: str(r.client) || 'Client', value: 1, kind: fbKind(r), sub: str(r.description), ref: day(r.id_date), texts: [str(r.sub_category), str(r.report_no)], id: r.id }));
  lists.feedback_clients = group(cMonth.filter((r) => fbKind(r) === 'achievements'), (r) => r.client).map((g) => ({ label: g.label, value: g.value }));

  // ---- Awards ----
  const isWelder = (r: Row) => same(r.award) === 'welderofthemonth', won = (r: Row) => /^(selected|winner)/i.test(str(r.status)), welders = rows.AWD.filter(isWelder);
  const awTo = latest(welders.map((r) => day(r.date).slice(0, 7))), aw = welders.filter((r) => awTo && day(r.date).startsWith(awTo)), awYear = welders.filter((r) => awTo && day(r.date).startsWith(awTo.slice(0, 4)) && day(r.date).slice(0, 7) <= awTo);
  count('awards.nominated', 'AWD', aw, awTo); count('awards.selected', 'AWD', aw.filter(won), awTo); count('awards.year_nominated', 'AWD', awYear, awTo); count('awards.year_selected', 'AWD', awYear.filter(won), awTo);
  fig('awards.year_share', 'AWD', ratio(awYear.filter(won).length, awYear.length), awYear.filter(won), awTo);
  count('awards.other', 'AWD', rows.AWD.filter((r) => !isWelder(r) && inMonth(r.date)));
  const awSites = group(aw, (r) => r.site); fig('awards.sites', 'AWD', awSites.length, aw, awTo);
  lists.award_sites = top(awSites.map((g) => ({ label: g.label, value: g.rows.filter(won).length, of: g.rows.length })), 6);
  lists.winners = aw.filter(won).map((r) => ({ label: str(r.winner), value: num(r.total), sub: [str(r.welder_id), str(r.site)].filter(Boolean).join(' · '), id: r.id }));
  if (awTo && awTo < month) notes.push({ register: 'AWD', text: `Data period: ${longMonth(awTo)} · ${pending}` });

  // ---- Lessons learned ----
  const l = rows.LLR.filter((r) => inMonth(r.date)), lYear = rows.LLR.filter((r) => inYear(r.date));
  count('lessons.count', 'LLR', l); count('lessons.year', 'LLR', lYear); count('lessons.open', 'LLR', lYear.filter((r) => !/^(closed|implemented)/i.test(str(r.status))));
  count('lessons.actions', 'LLR', l.filter((r) => str(r.action)));
  lists.lessons = l.map((r) => ({ label: str(r.description), value: 1, sub: str(r.situation), ref: day(r.date), texts: [str(r.issues) || str(r.description), str(r.action), str(r.discipline) || str(r.process)], id: r.id }));

  return { month, cutoff, figures, lists, notes };
}
