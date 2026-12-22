// Where a record stands in Plan, Do, Check, Act, and what it waits for. Worked out from the record, never stored.
import { REGISTERS } from './registers';
import { addDays, CLOSED_RE, toIsoDate } from './logic';
import { FINDING_DAYS, FINISHED_BEFORE } from './sqlrules';

export type Step = 'PLAN' | 'DO' | 'CHECK' | 'ACT' | 'DONE';
export const STEPS: Exclude<Step, 'DONE'>[] = ['PLAN', 'DO', 'CHECK', 'ACT'];
export const STEP_LABEL: Record<Step, string> = { PLAN: 'Plan', DO: 'Do', CHECK: 'Check', ACT: 'Act', DONE: 'Done' };
export const PDCA_REGISTERS = ['AUD', 'TRN', 'FND', 'RSK', 'OPP', 'LLR', 'CFB', 'CAI', 'MRA', 'ITT'];
export interface Pdca { step: Step; waits: string }

const MAIN_DATE: Record<string, string> = { AUD: 'plan_date', TRN: 'plan_date', FND: 'issue_date', LLR: 'date', CFB: 'id_date' };
const DONE: Pdca = { step: 'DONE', waits: '' };
const text = (v: unknown) => String(v ?? '').trim();
const isDate = (v: unknown) => /^\d{4}-\d\d-\d\d/.test(text(v));
/** "2 Open / 1 Closed" or "Open": work is left. "0 Open / 2 Closed": none. */
const someOpen = (v: unknown) => { const s = text(v), m = s.match(/(\d+)\s*open/i); return m ? Number(m[1]) > 0 : /^open$/i.test(s); };
const endStates = new Map(REGISTERS.map((r) => [r.code, (r.closedStatuses || []).map((s) => s.toLowerCase())]));
const ended = (code: string, status: string) => CLOSED_RE.test(status) || !!endStates.get(code)?.includes(status.toLowerCase());

/** Due date of a finding, the same rule as FINDING_DUE in sqlrules.ts. */
export function findingDue(d: Record<string, unknown>): string | null {
  if (text(d.finding_type).toUpperCase() === 'AFI') return null;
  const day = toIsoDate(d.issue_date), a = day && addDays(day, FINDING_DAYS), b = isDate(d.ca_target) ? text(d.ca_target).slice(0, 10) : null;
  return a && b ? (a < b ? a : b) : a || b;
}
/** Audits and trainings of former years count as completed, findings of the years up to 2025 as closed. */
export const finishedYear = (code: string, date: unknown, today: string) => isDate(date) && text(date) < (code === 'FND' ? FINISHED_BEFORE : `${today.slice(0, 4)}-01-01`);

/** An open audit, training, lesson or feedback of a former year (2026 or later). It is neither done nor part of this year's work: it is counted apart. */
export function isEarlier(code: string, d: Record<string, unknown>, today: string): boolean {
  const date = text(d[MAIN_DATE[code] || '']);
  if (code === 'FND' || !isDate(date) || date < FINISHED_BEFORE || date >= `${today.slice(0, 4)}-01-01`) return false;
  return !ended(code, text(d.status)) && !((code === 'AUD' || code === 'TRN') && isDate(d.actual_date));
}

/** d: the fields of the record; open_findings may be added when the findings of an audit have been counted. */
export function pdcaOf(code: string, d: Record<string, unknown>, today: string): Pdca | null {
  if (!PDCA_REGISTERS.includes(code)) return null;
  const st = text(d.status), s = st.toLowerCase(), has = (k: string) => text(d[k]) !== '', at = (step: Step, waits: string): Pdca => ({ step, waits });
  const main = text(d[MAIN_DATE[code] || '']);
  if (isDate(main) && main < FINISHED_BEFORE) return DONE; // finished years
  if (/^cancel/.test(s)) return DONE;
  if (isEarlier(code, d, today)) return null;
  const pastYear = code !== 'FND' && isDate(main) && main < `${today.slice(0, 4)}-01-01`;
  if (code === 'AUD') {
    if (s === 'closed') return DONE;
    if (!isDate(d.actual_date)) return s === 'postponed' ? at('PLAN', 'New date') : !isDate(d.plan_date) || text(d.plan_date) >= today ? at('PLAN', 'Planned date') : at('DO', 'Audit is overdue');
    return Number(d.open_findings) > 0 || someOpen(d.ncr_status) || someOpen(d.obs_status) ? at('ACT', 'Findings still open') : DONE;
  }
  if (code === 'TRN') {
    if (!isDate(d.actual_date)) return isDate(d.plan_date) && text(d.plan_date) < today ? at('DO', 'Training is overdue') : at('PLAN', 'Planned date');
    return pastYear || (has('evaluation') && !/^(no|n\/a)$/i.test(text(d.evaluation))) || has('feedback_pct') ? DONE : at('CHECK', 'Effectiveness check');
  }
  if (code === 'FND') {
    const type = text(d.finding_type).toUpperCase(), ncr = type === 'NCR', result = text(d.effectiveness_result).toLowerCase();
    if (s === 'closed') {
      if (/^not\s*effective|^ineffective/.test(result)) return at('ACT', 'New corrective action');
      if (ncr && (!has('root_cause') || !has('corrective_action'))) return at('ACT', 'Root cause and action missing');
      return ncr && (!result || result === 'pending') ? at('CHECK', 'Effectiveness check') : DONE;
    }
    if (type === 'AFI') return at('ACT', 'Decide on the improvement');
    if (!has('correction') && !has('corrective_action')) return at('ACT', 'Correction, root cause and action');
    if (ncr && !has('root_cause')) return at('ACT', 'Root cause');
    if (ncr && !has('corrective_action')) return at('ACT', 'Corrective action');
    return at('ACT', 'Evidence and closing');
  }
  if (ended(code, st)) return DONE;
  if (code === 'CFB') return /^complaint$/i.test(text(d.sub_category)) && !has('action') ? at('ACT', 'Action') : at('CHECK', 'Review');
  if (code === 'CAI') return at('ACT', 'Action in progress');
  if (code === 'RSK') return has('mitigation') ? at('DO', 'Mitigation in progress') : at('PLAN', 'Mitigation');
  if (code === 'OPP') return has('action') ? at('DO', 'Action in progress') : at('PLAN', 'Action');
  if (code === 'LLR') return has('action') ? at('ACT', 'Apply the lesson') : at('PLAN', 'Action');
  return isDate(d.target) && text(d.target) < today ? at('DO', 'Action is overdue') : at('DO', 'Action in progress'); // MRA, ITT
}
/** Fields pdcaOf reads. Long texts are only asked for by their first letters. */
export const PDCA_FIELDS = ['status', 'plan_date', 'issue_date', 'date', 'id_date', 'actual_date', 'target', 'ncr_status', 'obs_status', 'evaluation', 'feedback_pct', 'finding_type', 'sub_category', 'effectiveness_result', 'root_cause', 'correction', 'corrective_action', 'mitigation', 'action'];
