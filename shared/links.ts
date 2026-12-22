// Links between records. A link the user makes is stored; a link that follows from an equal number is worked out when a record is opened.

/** The wording of each kind, seen from the first and from the second record. */
export const KINDS: Record<string, { from: string; to: string }> = {
  raised: { from: 'Findings raised', to: 'Raised in' },
  action: { from: 'Corrective action', to: 'Action for' },
  risk: { from: 'Risk', to: 'Risk seen from' },
  lesson: { from: 'Lesson learned', to: 'Lesson from' },
  training: { from: 'Training given', to: 'Training because of' },
  improve: { from: 'Improvement or opportunity', to: 'Improvement from' },
  review: { from: 'Management review action', to: 'Decided because of' },
  related: { from: 'Related record', to: 'Related record' },
};
/** The register the form opens for a kind; the user can choose another one. */
export const KIND_REGISTER: Record<string, string> = { raised: 'FND', action: 'CAI', risk: 'RSK', lesson: 'LLR', training: 'TRN', improve: 'OPP', review: 'MRA' };
/** Too large to search in the link form, and never the source or result of a quality action by themselves. */
export const NOT_SEARCHED = ['RFI', 'WRR'];

export interface LinkRow {
  link: number | null; kind: string; label: string; auto: boolean; note: string | null;
  gone: boolean; unclear: boolean; register: string; key: string;
  record: { id: number; register: string; no: string; text: string; status: string | null } | null;
}

/** The number that stays the same when a register is loaded again. All findings of one report share the UID, so a finding is known by
 *  report and finding number; an audit and a customer feedback keep their UID when the report number is given later. */
export const UID_KEY = ['AUD', 'CFB'];
export function linkKey(register: string, r: { uid?: string | null; row_key?: string | null }): string {
  const key = String(r.row_key ?? '');
  if (UID_KEY.includes(register) && r.uid) return r.uid;
  return key.replace(/\|/g, '').trim() ? key : '';
}

const EMPTY = new Set(['', 'N/A', 'NA', 'N.A.', 'N.A', 'NIL', 'NONE', 'TBC', 'TBA', '-', '--']);
export const norm = (v: unknown) => String(v ?? '').trim().toUpperCase();
/** A value that stands for "nothing" never links two records. */
export const isEmptyRef = (v: unknown) => EMPTY.has(norm(v));

/** The report numbers a reference may start with: REPORT/OBS-1, REPORT-OBS-1, REPORT OBS-1. */
export function reportsIn(ref: string): string[] {
  const r = norm(ref), out: string[] = [];
  for (let i = 1; i < r.length - 1; i++) if (' /-'.includes(r[i])) { const p = r.slice(0, i).trim(); if (p && !isEmptyRef(p)) out.push(p); }
  return [...new Set(out)];
}
/** The findings a reference means: report and finding number together, or a finding number that only one finding has.
 *  More than one result means that the reference is not clear and must not become a link. */
export function matchFindings<T extends { report: string | null; no: string | null }>(ref: string, findings: T[]): T[] {
  const r = norm(ref);
  if (isEmptyRef(r)) return [];
  const both = findings.filter((f) => !isEmptyRef(f.report) && !isEmptyRef(f.no) && [' ', '/', '-'].some((s) => norm(f.report) + s + norm(f.no) === r));
  return both.length ? both : findings.filter((f) => norm(f.no) === r);
}
