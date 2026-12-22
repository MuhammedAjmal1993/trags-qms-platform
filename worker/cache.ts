// Response cache keyed by request + data version. Any record write bumps data_version,
// so dashboards are recomputed only after data changes; repeat views are served instantly.
import type { Env } from './lib';

let memVersion: { v: number; at: number } | null = null;

export async function dataVersion(env: Env): Promise<number> {
  if (memVersion && Date.now() - memVersion.at < 3000) return memVersion.v;
  const r = await env.DB.prepare("SELECT value FROM settings WHERE key='data_version'").first<{ value: string }>();
  memVersion = { v: Number(r?.value || 1), at: Date.now() };
  return memVersion.v;
}

/** A successful change of register data makes the cached dashboards old. Sign-in, the assistant and digital forms change nothing in them. */
export const changesData = (method: string, path: string, status: number) => !['GET', 'HEAD', 'OPTIONS'].includes(method) && status < 400
  && !path.startsWith('/api/auth') && path !== '/api/public/assistant' && !path.startsWith('/api/formats/') && !path.startsWith('/api/links');

export async function bumpVersion(env: Env) {
  await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('data_version','2') ON CONFLICT(key) DO UPDATE SET value = CAST(value AS INTEGER) + 1").run();
  memVersion = null;
}

/** The registers a query reads, taken from the query itself. null = cannot be told for certain, so it depends on all data. */
export function registersOf(query: string): string[] | null {
  const sql = query.replace(/\bCASE\b(?:(?!\bCASE\b)[\s\S])*?\bEND\b/gi, '0'); // a condition inside CASE does not limit the rows
  const tables = [...sql.matchAll(/\b(?:FROM|JOIN)\s+([a-z_]+)/gi)].map((m) => m[1].toLowerCase()).filter((t) => t !== 'json_each');
  if (!tables.length || tables.some((t) => t !== 'records') || /\bFROM\s+records(\s+(AS\s+)?[a-z]+)?\s*,/i.test(sql)) return null;
  const is = [...sql.matchAll(/\b(?:WHERE|AND)\s+(?:[a-z]+\.)?register\s*(?:=\s*('[A-Z]+')|IN\s*\(\s*('[A-Z]+'(?:\s*,\s*'[A-Z]+')*)\s*\))/gi)];
  if (is.length < tables.length) return null;
  // An OR beside the condition (not inside brackets) would let other registers in.
  const depth: number[] = []; let d = 0, text = false;
  for (let k = 0; k < sql.length; k++) { const ch = sql[k]; if (ch === "'") text = !text; else if (!text) { if (ch === '(') d++; else if (ch === ')') d--; } depth[k] = text ? -1 : d; }
  const levels = new Set(is.map((m) => depth[m.index]));
  for (const m of sql.matchAll(/\bOR\b/gi)) if (levels.has(depth[m.index])) return null;
  return [...new Set(is.flatMap((m) => (m[1] || m[2]).match(/[A-Z]+/g)!))].sort();
}

// One stored row per query: "<what it depends on>\n" and the answer. An answer that is one JSON text (json_group_array) is kept as it is,
// because encoding it a second time would cost processor time.
type Stored = Record<string, { d: string; r: unknown[] }>;
const pack = (x: { d: string; r: any[] }) => x.d + '\n' + (x.r.length === 1 && typeof x.r[0].j === 'string' && Object.keys(x.r[0]).length === 1 ? 'j' + x.r[0].j : 'r' + JSON.stringify(x.r));
const unpack = (b: string) => { const n = b.indexOf('\n'); return { d: b.slice(0, n), r: b[n + 1] === 'j' ? [{ j: b.slice(n + 2) }] : JSON.parse(b.slice(n + 2)) }; };
const hash = (s: string) => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return (a >>> 0).toString(36) + (b >>> 0).toString(36) + s.length.toString(36); };

/** Runs the queries of one page and keeps each answer until a register it reads changes. A page then recounts only what changed. */
class Parts {
  old: Stored = {}; used: Stored = {}; fresh: string[] = []; versions: Record<string, number> | null = null;
  constructor(readonly env: Env, readonly key: string, readonly all: string) {}
  async run(list: Query[]): Promise<any[]> {
    if (!this.versions) {
      const [v, o] = await this.env.DB.batch<any>([this.env.DB.prepare('SELECT register, v FROM register_versions'), this.env.DB.prepare('SELECT k, body FROM api_cache WHERE k >= ?1 AND k < ?2').bind(`${this.key}#`, `${this.key}$`)]);
      this.versions = Object.fromEntries(v.results.map((x) => [x.register, x.v]));
      for (const x of o.results) this.old[x.k.slice(this.key.length + 1)] = unpack(x.body);
    }
    const ids = list.map((s) => hash(s.sql + '\u0001' + JSON.stringify(s.args))), deps = list.map((s) => this.dep(s.sql));
    const open = list.map((_, i) => i).filter((i) => !this.used[ids[i]] && this.old[ids[i]]?.d !== deps[i]);
    const got = open.length ? await this.env.DB.batch<any>(open.map((i) => list[i].real())) : [];
    open.forEach((i, n) => { this.used[ids[i]] = { d: deps[i], r: got[n].results }; this.fresh.push(ids[i]); });
    return list.map((_, i) => ({ success: true, meta: {}, results: (this.used[ids[i]] ??= this.old[ids[i]]).r }));
  }
  dep(sql: string) { const r = registersOf(sql); return r ? `${dayNo()}|${r.map((x) => x + (this.versions![x] ?? 0)).join()}` : `${dayNo()}|${this.all}`; }
  save(): D1PreparedStatement[] {
    const P = (sql: string) => this.env.DB.prepare(sql), gone = Object.keys(this.old).filter((k) => !this.used[k]).map((k) => `${this.key}#${k}`);
    const rows = this.fresh.map((k) => [`${this.key}#${k}`, pack(this.used[k])]).filter((x) => x[1].length < 1_500_000);
    return [...rows.map(([k, body]) => P("INSERT INTO api_cache (k, v, body, at) VALUES (?,0,?,datetime('now')) ON CONFLICT(k) DO UPDATE SET body = excluded.body, at = excluded.at").bind(k, body)),
      ...(gone.length ? [P('DELETE FROM api_cache WHERE k IN (SELECT value FROM json_each(?))').bind(JSON.stringify(gone))] : [])];
  }
  view(): Env { return { ...this.env, DB: { prepare: (sql: string) => new Query(this, sql, []), batch: (l: Query[]) => this.run(l) } as unknown as D1Database }; }
}
class Query {
  constructor(readonly p: Parts, readonly sql: string, readonly args: unknown[]) {}
  bind(...a: unknown[]) { return new Query(this.p, this.sql, a); }
  real() { const s = this.p.env.DB.prepare(this.sql); return this.args.length ? s.bind(...this.args) : s; }
  async all() { return (await this.p.run([this]))[0]; }
  async first(col?: string) { const r = (await this.all()).results[0]; return r === undefined ? null : col === undefined ? r : r[col] ?? null; }
}
/** Overdue, due soon and "this year" change with the date, so a stored answer is good for one day. Some queries use the day in Qatar and
 *  some the UTC day, so the number goes up at both midnights. */
const dayNo = () => Math.floor(Date.now() / 86_400_000) + Math.floor((Date.now() + 3 * 3_600_000) / 86_400_000);

// Bump CODE_VERSION whenever the shape of a cached response changes, so old entries are not served.
const CODE_VERSION = 'r14';
/** parts: keep the answer of every query separately (build must use the env it is given, and only read).
 *  registers: the whole answer depends on these registers only. */
export async function cached(env: Env, key0: string, build: (env: Env) => Promise<string>, opts: { parts?: boolean; registers?: string[] } = {}): Promise<Response> {
  const key = `${CODE_VERSION}:${key0}`;
  const all = await dataVersion(env);
  const data = opts.registers ? (await env.DB.prepare(`SELECT COALESCE(SUM(v),0) AS v FROM register_versions WHERE register IN (${opts.registers.map(() => '?').join()})`).bind(...opts.registers).first<{ v: number }>())!.v : all;
  const v = data * 100_000 + dayNo();
  const hit = await env.DB.prepare('SELECT v, body FROM api_cache WHERE k = ?').bind(key).first<{ v: number; body: string }>();
  let body: string;
  if (hit && hit.v === v) body = hit.body;
  else {
    const parts = opts.parts ? new Parts(env, key, String(all)) : null;
    body = await build(parts ? parts.view() : env);
    const save = [...(parts?.save() ?? []), body.length < 1_800_000 ? env.DB.prepare("INSERT INTO api_cache (k, v, body, at) VALUES (?,?,?,datetime('now')) ON CONFLICT(k) DO UPDATE SET v = excluded.v, body = excluded.body, at = excluded.at").bind(key, v, body) : null].filter((x) => !!x);
    if (save.length) await env.DB.batch(save);
  }
  return new Response(body, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-data-version': String(all) } });
}

/** Runs a query over all registers in parts: the two large registers, which change once a month, are read apart from the others.
 *  sql has <where> in the place of "WHERE deleted=0 AND register ...". The caller joins the rows of the parts. */
export async function byParts(env: Env, sql: string, ...args: unknown[]): Promise<any[]> {
  const run = ["register='RFI'", "register='WRR'", "register IN (SELECT code FROM registers WHERE code NOT IN ('RFI','WRR'))"].map((w) => env.DB.prepare(sql.replace('<where>', `WHERE ${w} AND deleted=0`)).bind(...args));
  return (await env.DB.batch<any>(run)).flatMap((r) => r.results);
}
