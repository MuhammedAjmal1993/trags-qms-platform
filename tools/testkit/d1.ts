// A D1 database for tests: the same calls as Cloudflare's, answered by Node's own SQLite in memory.
import { DatabaseSync } from 'node:sqlite';
import { REGISTERS } from '../../shared/registers';
import { MIGRATIONS } from '../../worker/schema';

export function testDb() {
  const db = new DatabaseSync(':memory:');
  for (const m of MIGRATIONS) for (const s of m.sql) db.exec(s);
  for (const r of REGISTERS) db.prepare('INSERT OR IGNORE INTO registers (code, name, module, sort, config) VALUES (?,?,?,?,?)').run(r.code, r.name, r.module, r.sort, JSON.stringify(r));
  const log: { sql: string; args: any[] }[] = [];
  const clean = (v: any) => (v === undefined ? null : typeof v === 'boolean' ? Number(v) : v);
  const stmt = (sql: string, args: any[] = []): any => ({
    bind: (...a: any[]) => stmt(sql, a.map(clean)),
    run: async () => exec(sql, args), all: async () => exec(sql, args),
    first: async (col?: string) => { const r: any = exec(sql, args).results[0]; return r ? (col ? r[col] : r) : null; },
    _run: () => exec(sql, args),
  });
  function exec(sql: string, args: any[]) {
    log.push({ sql, args });
    const s = db.prepare(sql);
    if (s.columns().length) return { success: true, results: s.all(...args).map((r) => ({ ...r })) as any[], meta: { changes: 0 } };
    const r = s.run(...args);
    return { success: true, results: [] as any[], meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
  }
  const DB: any = {
    prepare: (sql: string) => stmt(sql),
    batch: async (l: any[]) => { db.exec('BEGIN'); try { const r = l.map((s) => s._run()); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } },
    exec: async (sql: string) => db.exec(sql),
  };
  return { DB, log, raw: db, plan: (q: { sql: string; args: any[] }) => (db.prepare('EXPLAIN QUERY PLAN ' + q.sql).all(...q.args) as any[]).map((r) => r.detail as string) };
}
