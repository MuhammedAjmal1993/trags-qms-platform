// Track of a record: the corporate QMS or a project. Worked out from the register, never stored and never guessed.
import { REGISTERS } from './registers';

export type Track = 'QMS' | 'PROJECT';
export const TRACK_LABEL: Record<Track, string> = { QMS: 'Corporate QMS', PROJECT: 'Project' };
/** WON of the corporate QMS. */
export const QMS_WON = '1010010';
/** Registers with the column Primary Category. There the column decides, and the WON is not used. */
export const PRIMARY_REGISTERS = REGISTERS.filter((r) => r.columns.some((c) => c.key === 'primary')).map((r) => r.code);
/** Registers without that column that always belong to the corporate QMS (decided by the user on 22-Dec-2026). */
const ALWAYS_QMS = ['MRM', 'MRA', 'CRT', 'ITT'];

const clean = (v: unknown) => String(v ?? '').replace(/^[ \t\r\n\u00a0]+|[ \t\r\n\u00a0]+$/g, '');

export function trackOf(code: string, row: { primary?: unknown; won?: unknown }): Track | null {
  if (PRIMARY_REGISTERS.includes(code)) {
    const p = clean(row.primary).toUpperCase();
    return p === 'PROJECT' || p === 'PROJECTS' ? 'PROJECT' : p === 'QMS' || p === 'QUALITY' || p === 'IMS' ? 'QMS' : null;
  }
  if (ALWAYS_QMS.includes(code)) return 'QMS';
  const won = clean(row.won).replace(/\.0$/, '');
  return won === QMS_WON ? 'QMS' : /^\d{7}$/.test(won) ? 'PROJECT' : null;
}

/** The same rule as an SQL expression over the table records. */
export function trackSql(alias = ''): string {
  const a = alias ? `${alias}.` : '', list = (l: string[]) => l.map((x) => `'${x}'`).join(',');
  const trim = (x: string) => `TRIM(${x}, char(32,9,10,13,160))`, p = `UPPER(${trim(`json_extract(${a}data,'$.primary')`)})`, w = trim(`${a}won`), d7 = '[0-9]'.repeat(7);
  return `CASE WHEN ${a}register IN (${list(PRIMARY_REGISTERS)}) THEN CASE WHEN ${p} IN ('PROJECT','PROJECTS') THEN 'PROJECT' WHEN ${p} IN ('QMS','QUALITY','IMS') THEN 'QMS' END`
    + ` WHEN ${a}register IN (${list(ALWAYS_QMS)}) THEN 'QMS' WHEN ${w} IN ('${QMS_WON}','${QMS_WON}.0') THEN 'QMS' WHEN ${w} GLOB '${d7}' OR ${w} GLOB '${d7}.0' THEN 'PROJECT' END`;
}
