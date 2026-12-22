// How recent a register is: the newest date typed in it. A file can be saved today and still hold no new entry.
import { toIsoDate } from '../../shared/logic';

export const ENTRY_DATE: Record<string, string> = {
  AUD: 'actual_date', FND: 'issue_date', TRN: 'actual_date', CFB: 'id_date', WRR: 'input_date', RFI: 'rfi_date', NFI: 'nfi_received', LLR: 'date', AWD: 'date',
};

/** Newest entry date, not after today (typing errors such as 2062 are ignored). null: no dated entry. */
export function newestEntry(code: string, rows: Record<string, unknown>[], today: string): string | null {
  const key = ENTRY_DATE[code];
  if (!key) return null;
  let newest: string | null = null;
  for (const r of rows) {
    const d = toIsoDate(r[key]);
    if (d && d <= today && (!newest || d > newest)) newest = d;
  }
  return newest;
}
