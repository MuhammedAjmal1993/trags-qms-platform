// Chooses the register rows to upload: only those that differ from the last successful upload.
// The website reads and compares every row it is sent, which uses up the database's daily read allowance.
import { createHash } from 'node:crypto';
import type { RegisterConfig } from '../../shared/registers';
import { rowKey } from '../../shared/logic';

type Row = Record<string, unknown>;
/** Key of a row (or group of rows) → fingerprint of what was last uploaded. */
export type Known = Record<string, string>;

export function rowHash(row: Row): string {
  const ordered = Object.keys(row).sort().map((k) => [k, row[k]]);
  return createHash('sha256').update(JSON.stringify(ordered)).digest('base64').slice(0, 16);
}

/** send: rows to upload. next: what to remember once they are uploaded. gone: keys no longer in the file (never deleted on the website). */
export function pickChanged(cfg: RegisterConfig, rows: Row[], known: Known): { send: Row[]; next: Known; gone: string[] } {
  // The website matches the n-th row with a key to its n-th record, so rows sharing a key are sent together or not at all.
  const groups = new Map<string, Row[]>();
  for (const r of rows) { const k = rowKey(cfg, r); const g = groups.get(k); if (g) g.push(r); else groups.set(k, [r]); }
  const send: Row[] = [];
  const next: Known = {};
  for (const [key, group] of groups) {
    next[key] = group.length === 1 ? rowHash(group[0]) : rowHash({ rows: group.map(rowHash) });
    if (known[key] !== next[key]) send.push(...group);
  }
  return { send, next, gone: Object.keys(known).filter((k) => !groups.has(k)) };
}
