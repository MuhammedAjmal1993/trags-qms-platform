// Short first screens of the entry forms, and the numbers TRAGS gives to its own findings.
import type { RegisterConfig } from './registers';
import { missingRequired, toIsoDate } from './logic';

export const SHORT: Record<string, string[]> = {
  FND: ['report_no', 'finding_type', 'finding_no', 'process', 'location', 'description', 'recipient'],
  AUD: ['primary', 'sub_category', 'ext_int', 'won', 'plan_date', 'process', 'auditor'],
  CFB: ['sub_category', 'id_date', 'client', 'won', 'description'],
  TRN: ['subject', 'primary', 'won', 'plan_date', 'process', 'conducted_by'],
  NFI: ['nfi_no', 'po_no', 'won', 'required_date', 'location', 'tpi_agency', 'result'],
};
/** Registers of "+ Add", in this order. */
export const ADD_REGISTERS = ['FND', 'AUD', 'TRN', 'CFB', 'NFI'];
export const ADD_LABEL: Record<string, string> = { FND: 'Finding', AUD: 'Audit', TRN: 'Training', CFB: 'Customer feedback', NFI: 'NFI' };
const text = (v: unknown) => String(v ?? '').trim();

/** Fields of the first screen; some appear only when they are needed. */
export function shortFields(code: string, v: Record<string, unknown>, today: string): string[] {
  const f = SHORT[code] || [];
  if (code === 'TRN' && (text(v.actual_date) || /^conducted$/i.test(text(v.status)) || (text(v.plan_date) && text(v.plan_date) <= today))) return [...f, 'actual_date', 'participants'];
  if (code === 'CFB' && /^customer satisfaction survey$/i.test(text(v.sub_category))) return [...f, ...Array.from({ length: 10 }, (_, i) => `s${i + 1}`)];
  return f;
}
/** Required fields that are still empty and do not stand on the first screen. */
export const hiddenRequired = (cfg: RegisterConfig, v: Record<string, unknown>, first: string[]): string[] => missingRequired(cfg, v).filter((k) => !first.includes(k));

// ---- finding numbers ------------------------------------------------------------------------
/** An empty number is given by the platform only for internal findings; a client's number is typed as issued. */
export const givesNumber = (d: Record<string, unknown>) => /^internal$/i.test(text(d.ext_int)) && /^(ncr|observation|afi)$/i.test(text(d.finding_type));
/** The series a number belongs to: all NCRs of a year, or one kind of finding in one report. Empty when no number is given. */
export function numberSeries(d: Record<string, unknown>): string {
  if (!givesNumber(d)) return '';
  const type = text(d.finding_type).toUpperCase();
  return type === 'NCR' ? `NCR ${(toIsoDate(d.issue_date) || new Date().toISOString()).slice(0, 4)}` : `${type} ${text(d.report_no).toUpperCase()}`;
}
/** Marks of a number shown by "Next #": the shown number, its series, the number before it, and that it was taken back. They are never stored. */
export const NUMBER_MARKS = ['_auto_no', '_no_for', '_no_was', '_no_lost'];
export const dropMarks = (d: Record<string, unknown>) => { for (const k of NUMBER_MARKS) delete d[k]; };
/** The next NCR number. The series has run on without a restart since 2020 (20/126 ... 26/242), so all years count. */
export function nextNcr(existing: string[], year: string): string {
  let n = 0;
  for (const x of existing) { const m = text(x).match(/^\d\d\/(\d{1,4})$/); if (m) n = Math.max(n, Number(m[1])); }
  return `${year.slice(2)}/${n + 1}`;
}
/** The next OBS or AFI number within a report, in the style the report already uses (OBS-1 or OBS-001). */
export function nextInReport(type: string, report: string, existing: string[]): string {
  const p = /^afi$/i.test(type) ? 'AFI' : 'OBS', re = new RegExp(`^${p}-(\\d+)$`, 'i');
  let n = 0, pad = 1;
  for (const x of existing) { const m = text(x).match(re); if (m) { n = Math.max(n, Number(m[1])); if (m[1].startsWith('0')) pad = Math.max(pad, m[1].length); } }
  // A surveillance report holds one observation, and the register gives it the number of the report.
  if (p === 'OBS' && !existing.length && /^TRG-SUR-/i.test(text(report))) return text(report);
  return `${p}-${String(n + 1).padStart(pad, '0')}`;
}
