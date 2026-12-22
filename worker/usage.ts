// Counts the database rows read and written per day. The free plan stops all pages for the rest of the day at
// 5,000,000 rows read; the day starts at 00:00 UTC (03:00 in Qatar). The count is saved at most once a minute;
// a heavy request is saved at once, because this copy of the worker may stop before the minute is over.
import type { Env } from './lib';

export const READ_LIMIT = 5_000_000, READ_WARNING = 3_000_000;
let read = 0, written = 0, last = 0; // not saved yet, in this running copy of the worker

const day = (at: Date) => at.toISOString().slice(0, 10);
const add = (r: number, w: number) => { read += r; written += w; };
const note = <T extends { meta?: any }>(r: T): T => { add(Number(r?.meta?.rows_read) || 0, Number(r?.meta?.rows_written) || 0); return r; };

class Counted {
  constructor(readonly inner: D1PreparedStatement) {}
  bind(...a: unknown[]) { return new Counted(this.inner.bind(...a)); }
  async all() { return note(await this.inner.all()); }
  async run() { return note(await this.inner.run()); }
  /** D1 gives no row count with first(), so the same query is read with all(). */
  async first(col?: string) { const r = (await this.all()).results[0] as Record<string, unknown> | undefined; return r === undefined ? null : col === undefined ? r : r[col] ?? null; }
  raw(o?: any) { return this.inner.raw(o); }
}

export function metered<E extends Env>(env: E) {
  const DB = env.DB;
  const counted = {
    prepare: (sql: string) => new Counted(DB.prepare(sql)),
    batch: async (list: Counted[]) => (await DB.batch(list.map((s) => s.inner))).map(note),
    exec: (sql: string) => DB.exec(sql),
  };
  return {
    env: { ...env, DB: counted as unknown as D1Database } as E,
    add,
    async save(at = new Date()) {
      const wait = at.getTime() - last;
      if (!read && !written) return;
      if (read < 5000 && (wait < 60_000 || (read < 500 && wait < 600_000))) return;
      const [r, w] = [read, written]; read = 0; written = 0; last = at.getTime();
      try {
        const up = (key: string, n: number) => DB.prepare("INSERT INTO settings (key, value) VALUES (?1, ?2 || ' ' || ?3) ON CONFLICT(key) DO UPDATE SET value = CASE WHEN substr(settings.value,1,10) = ?2 THEN ?2 || ' ' || (CAST(substr(settings.value,12) AS INTEGER) + ?3) ELSE excluded.value END").bind(key, day(at), n);
        await DB.batch([up('db_reads', r), up('db_writes', w)]);
      } catch { add(r, w); /* counting must never stop a page */ }
    },
  };
}

export async function readUsage(env: Env, at = new Date()): Promise<{ day: string; read: number; written: number }> {
  const r = await env.DB.prepare("SELECT key, value FROM settings WHERE key IN ('db_reads','db_writes')").all<{ key: string; value: string }>();
  const of = (k: string) => { const v = r.results.find((x) => x.key === k)?.value ?? ''; return v.startsWith(day(at)) ? Number(v.slice(11)) || 0 : 0; };
  return { day: day(at), read: of('db_reads'), written: of('db_writes') };
}
