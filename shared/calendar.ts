// The quality calendar of a year: the fixed rhythm of the QMS and the reading of typed dates.

export type CalKind = 'audit' | 'training' | 'event' | 'mrm' | 'action' | 'certificate' | 'dnv' | 'document' | 'update' | 'week' | 'policy';
export const CAL_LABEL: Record<CalKind, string> = { audit: 'Audit', training: 'Training', event: 'Event', mrm: 'Management review', action: 'MRM action', certificate: 'Certificate', dnv: 'DNV', document: 'Document', update: 'Monthly update', week: 'World Quality Week', policy: 'Quality policy' };
/** exact = false: only the month is known, and the page never shows it as a day. date = null: the typed text is no date. */
export interface CalItem { date: string | null; exact: boolean; kind: CalKind; title: string; register: string | null; id: number | null; done: boolean; track: 'QMS' | 'PROJECT' | null; to: string | null }
/** Only these can be done or missed; a fixed date, a certificate or a document has no result of its own. */
export const hasResult = (i: Pick<CalItem, 'kind' | 'id'>): boolean => i.id !== null && ['audit', 'training', 'event', 'mrm', 'action', 'week'].includes(i.kind);
export interface Rhythm { date: string; exact: boolean; kind: 'update' | 'mrm' | 'week' | 'policy'; title: string }

const two = (n: number) => String(n).padStart(2, '0');
/** The day of the monthly quality update: the second Thursday. */
export function secondThursday(year: number, month: number): string {
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  return `${year}-${two(month)}-${two(8 + ((4 - first + 7) % 7))}`;
}
export function rhythm(year: number): Rhythm[] {
  const out: Rhythm[] = Array.from({ length: 12 }, (_, i) => ({ date: secondThursday(year, i + 1), exact: true, kind: 'update', title: 'Monthly quality update' }));
  out.push({ date: `${year}-03-01`, exact: false, kind: 'mrm', title: `Full-year management review of ${year - 1}` }, { date: `${year}-10-01`, exact: false, kind: 'mrm', title: 'Half-year management review, January to June' }, { date: `${year}-11-01`, exact: false, kind: 'week', title: 'World Quality Week' });
  // The Quality Policy of 01-Jun-2026 is reviewed every two years.
  if (year >= 2028 && year % 2 === 0) out.push({ date: `${year}-06-01`, exact: true, kind: 'policy', title: 'Quality Policy review' });
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** Reads a typed date: a day, or only a month and year. Anything else is null and is never guessed. */
export function typedDate(v: unknown, day: (v: unknown) => string | null): { date: string; exact: boolean } | null {
  const s = String(v ?? '').trim(), d = day(s);
  if (d) return { date: d, exact: true };
  let m = s.match(/^([a-z]{3,9})[\s\-/.,']+(\d{4}|\d{2})$/i);
  if (m) { const i = MON.indexOf(m[1].slice(0, 3).toLowerCase()); if (i >= 0) return { date: `${m[2].length === 2 ? '20' + m[2] : m[2]}-${two(i + 1)}-01`, exact: false }; }
  m = s.match(/^(\d{4})[-/.](\d{1,2})$/) || (s.match(/^(\d{1,2})[-/.](\d{4})$/)?.map((x, i, a) => (i === 1 ? a[2] : i === 2 ? a[1] : x)) as RegExpMatchArray | undefined) || null;
  return m && +m[2] >= 1 && +m[2] <= 12 ? { date: `${m[1]}-${two(+m[2])}-01`, exact: false } : null;
}
