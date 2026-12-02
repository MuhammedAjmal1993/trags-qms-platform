// Semantic search over register records for the QA/QC Assistant (retrieval step of the RAG flow).
//
// Background (cron, a few records a minute): each eligible record's text is turned into a 384-number "meaning
// vector" by Workers AI (bge-small) and stored in rec_vec. Records are found through a cursor over their ids,
// so an idle minute reads nothing.
// Question time, kept inside the free plan (10 ms CPU, 50 D1 queries, daily row reads):
//   1. the question is embedded once;
//   2. per register, the newest SCAN_CAP rows are read as 12 integers each (sign bits) and ranked by Hamming
//      distance, which costs the worker almost nothing;
//   3. the closest RERANK candidates are read with their full vectors and ranked by cosine similarity;
//   4. the winners are read from `records` and become links to the exact record.
// A daily row-read budget switches this off (keyword search remains) before it can use the free allowance.
import type { Env, SessionUser } from './lib';
import { can } from './lib';
import { MODULE_OF_REGISTER, REGISTERS } from '../shared/registers';
import type { Hit } from './search';

export const EMBED_MODEL = '@cf/baai/bge-small-en-v1.5';
const QUERY_PREFIX = 'Represent this sentence for searching relevant passages: ';
const WORDS = 12;
const DAILY_EMBED_CAP = 10000;   // records embedded per day (D1 writes)
const DAILY_SCAN_BUDGET = 3_000_000; // rows read by question-time scans per day (of 5 million free)
const WINDOW = 400, BATCH = 30;
const RERANK = 40;

// Registers whose records answer "what happened" questions, and the fields that hold their free text.
const TEXT_KEYS: Record<string, string[]> = {
  FND: ['description', 'root_cause', 'corrective_action'],
  NFI: ['itp_desc', 'comments', 'remarks'],
  SRC: ['item', 'findings', 'remarks'],
  RFI: ['activity', 'remarks'],
  TRN: ['subject', 'remarks'],
  LLR: ['description', 'situation', 'action'],
  CFB: ['description', 'root_cause'],
};
export const EMBED_REGISTERS = Object.keys(TEXT_KEYS);
// Newest rows searched per register. RFI and NFI are large; only RFIs with a remark or a rejection are embedded at all.
const SCAN_CAP: Record<string, number> = { FND: 4000, NFI: 3000, SRC: 2000, RFI: 3000, TRN: 3000, LLR: 1000, CFB: 1000 };
const ALL_KEYS = [...new Set(Object.values(TEXT_KEYS).flat())];
const NAME = new Map(REGISTERS.map((r) => [r.code, r.name]));
const TEXT_SQL = ALL_KEYS.map((k) => `json_extract(data,'$.${k}') AS t_${k}`).join(', ');

export interface SemHit extends Hit { score: number; text: string }

// ---------- vectors ----------
function unit(v: number[]): number[] { const n = Math.hypot(...v) || 1; return v.map((x) => x / n); }
export function quantise(v: number[]): { words: number[]; bytes: Uint8Array } {
  const u = unit(v);
  const words = new Array<number>(WORDS).fill(0);
  u.forEach((x, i) => { if (x > 0) words[i >> 5] |= 1 << (i & 31); });
  return { words, bytes: new Uint8Array(Int8Array.from(u, (x) => Math.max(-127, Math.min(127, Math.round(x * 127)))).buffer) };
}
function popcount(x: number): number { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24; }
export function hamming(a: number[], b: ArrayLike<number>, off = 0): number { let d = 0; for (let i = 0; i < WORDS; i++) d += popcount((a[i] ^ (b[off + i] as number)) | 0); return d; }
export function cosine(q: number[], stored: ArrayLike<number>): number { let s = 0; for (let i = 0; i < q.length; i++) s += q[i] * ((stored[i] << 24) >> 24); return s / 127; }

async function embed(env: Env, texts: string[]): Promise<number[][]> {
  const out: any = await env.AI.run(EMBED_MODEL as any, { text: texts } as any);
  return out?.data || [];
}

/** The text that describes a record, or '' when it should not be searched. */
export function recordText(register: string, row: Record<string, unknown>): string {
  const keys = TEXT_KEYS[register];
  if (!keys) return '';
  if (register === 'RFI' && !(/reject/i.test(String(row.status || '')) || String(row.t_remarks || '').trim())) return '';
  const body = keys.map((k) => String(row[`t_${k}`] ?? '').trim()).filter(Boolean).join('. ');
  if (body.length < 12) return '';
  const head = [NAME.get(register), row.finding_type, row.category, row.process].filter(Boolean).join(' · ');
  return `${head}: ${body}`.slice(0, 600);
}

// ---------- background job ----------
const COLS = `id, register, status, finding_type, category, process, ${TEXT_SQL}`;
export async function embedRecords(env: Env, limit = BATCH): Promise<number> {
  const today = new Date().toISOString().slice(0, 10);
  const [st, mx, rd] = await env.DB.batch([
    env.DB.prepare("SELECT key, value FROM settings WHERE key IN ('embed_cursor','embed_day')"),
    env.DB.prepare('SELECT MAX(id) AS m FROM records'),
    env.DB.prepare('SELECT id FROM rec_redo LIMIT ?').bind(limit),
  ]);
  const set = new Map((st.results as any[]).map((r) => [r.key, r.value as string]));
  const cursor = Number(set.get('embed_cursor') || 0), maxId = Number((mx.results[0] as any)?.m || 0);
  const [day, usedRaw] = String(set.get('embed_day') || '').split(':');
  const used = day === today ? Number(usedRaw) || 0 : 0;
  if (used >= DAILY_EMBED_CAP) return 0;
  const redo = (rd.results as any[]).map((r) => r.id as number);
  if (!redo.length && cursor >= maxId) return 0;

  let rows: any[]; let next = cursor;
  if (redo.length) rows = (await env.DB.prepare(`SELECT ${COLS} FROM records WHERE id IN (${redo.map(() => '?').join(',')}) AND deleted = 0`).bind(...redo).all<any>()).results;
  else {
    // "+" keeps the planner on the id range: no register index scan over every row.
    rows = (await env.DB.prepare(`SELECT ${COLS} FROM records WHERE id > ? AND id <= ? AND +deleted = 0 AND +register IN (${EMBED_REGISTERS.map(() => '?').join(',')}) ORDER BY id LIMIT ?`)
      .bind(cursor, cursor + WINDOW, ...EMBED_REGISTERS, limit).all<any>()).results;
    next = rows.length >= limit ? rows[rows.length - 1].id : Math.min(cursor + WINDOW, maxId);
  }
  const items = rows.map((r) => ({ r, text: recordText(r.register, r) })).filter((x) => x.text);
  const stmts: D1PreparedStatement[] = [];
  if (items.length) {
    const vectors = await embed(env, items.map((x) => x.text));
    if (vectors.length !== items.length) return 0;
    items.forEach((x, i) => {
      const q = quantise(vectors[i]);
      stmts.push(env.DB.prepare(`INSERT OR REPLACE INTO rec_vec (register, record_id, ${Array.from({ length: WORDS }, (_, k) => `h${k}`).join(', ')}, vec) VALUES (?, ?, ${'?, '.repeat(WORDS)}?)`).bind(x.r.register, x.r.id, ...q.words, q.bytes));
    });
  }
  // Redo entries whose record is gone or has nothing to embed any more lose their vector.
  const live = new Set(items.map((x) => x.r.id));
  for (const id of redo) { if (!live.has(id)) stmts.push(env.DB.prepare(`DELETE FROM rec_vec WHERE register IN (${EMBED_REGISTERS.map(() => '?').join(',')}) AND record_id = ?`).bind(...EMBED_REGISTERS, id)); stmts.push(env.DB.prepare('DELETE FROM rec_redo WHERE id = ?').bind(id)); }
  if (next !== cursor) stmts.push(env.DB.prepare("INSERT INTO settings (key, value) VALUES ('embed_cursor', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(String(next)));
  if (items.length) stmts.push(env.DB.prepare("INSERT INTO settings (key, value) VALUES ('embed_day', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(`${today}:${used + items.length}`));
  if (stmts.length) await env.DB.batch(stmts);
  return items.length;
}

// ---------- question time ----------
const toHit = (r: any, score: number): SemHit => {
  const text = (TEXT_KEYS[r.register] || []).map((k) => String(r[`t_${k}`] ?? '').trim()).filter(Boolean).join('. ');
  const name = NAME.get(r.register) || r.register;
  return {
    register: r.register, name, id: r.id, score, text,
    title: ([[r.finding_type, r.report_no || r.uid].filter(Boolean).join(' '), text.slice(0, 55) + (text.length > 55 ? '…' : '')].filter(Boolean).join(' · ')) || `${name} #${r.id}`,
    sub: [r.won && `WON ${r.won}`, r.client, r.status, r.plan_date, text.slice(0, 140)].filter(Boolean).join(' · '),
    to: recordLink(r.register, r.id),
  };
};
/** Opens the record itself: the register page fetches /api/item/:id for ?id= and shows its drawer. */
export const recordLink = (register: string, id: number) => `/r/${register}?id=${id}&year=`;

export async function semanticRecords(env: Env, user: SessionUser, topic: string, only: string[] = [], max = 10): Promise<SemHit[]> {
  const regs = EMBED_REGISTERS.filter((r) => can(user, MODULE_OF_REGISTER[r], 'view') && (!only.length || only.includes(r)));
  if (!regs.length || !topic.trim()) return [];
  const today = new Date().toISOString().slice(0, 10);
  const spent = await env.DB.prepare("SELECT n FROM rate_limits WHERE k = 'sem-rows' AND window = ?").bind(today).first<{ n: number }>();
  if ((spent?.n ?? 0) >= DAILY_SCAN_BUDGET) return [];
  const [qv] = await embed(env, [QUERY_PREFIX + topic.slice(0, 300)]);
  if (!qv) return [];
  const q = unit(qv), { words } = quantise(qv);
  const cols = Array.from({ length: WORDS }, (_, k) => `h${k}`).join(', ');
  // One narrow scan per register, so a very large register cannot crowd out the others.
  const scans = await env.DB.batch(regs.map((r) => env.DB.prepare(`SELECT register, record_id, ${cols} FROM rec_vec WHERE register = ? ORDER BY record_id DESC LIMIT ?`).bind(r, only.length === 1 ? SCAN_CAP[r] * 2 : SCAN_CAP[r])));
  let scanned = 0;
  const cand: { r: string; id: number; d: number }[] = [];
  for (const s of scans) for (const row of s.results as any[]) {
    scanned++;
    let d = 0;
    for (let i = 0; i < WORDS; i++) d += popcount((words[i] ^ row[`h${i}`]) | 0);
    cand.push({ r: row.register, id: row.record_id, d });
  }
  await env.DB.prepare("INSERT INTO rate_limits (k, n, window) VALUES ('sem-rows', ?, ?) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN window = excluded.window THEN n + excluded.n ELSE excluded.n END, window = excluded.window").bind(scanned, today).run().catch(() => {});
  if (!cand.length) return [];
  cand.sort((a, b) => a.d - b.d);
  const top = cand.slice(0, RERANK);
  const vecs = await env.DB.prepare(`SELECT register, record_id, vec FROM rec_vec WHERE register IN (${regs.map(() => '?').join(',')}) AND record_id IN (${top.map(() => '?').join(',')})`).bind(...regs, ...top.map((c) => c.id)).all<any>();
  const want = new Set(top.map((c) => `${c.r}:${c.id}`));
  const scored = (vecs.results as any[]).filter((v) => want.has(`${v.register}:${v.record_id}`)).map((v) => ({ r: v.register as string, id: v.record_id as number, s: cosine(q, v.vec) })).sort((a, b) => b.s - a.s);
  // Keep what is clearly related: above a floor and close to the best match.
  const best = scored[0]?.s ?? 0;
  const keep = scored.filter((x) => x.s >= 0.52 && x.s >= best - 0.2).slice(0, max + 6);
  if (!keep.length) return [];
  const rows = await env.DB.prepare(`SELECT id, register, uid, won, client, status, report_no, finding_type, plan_date, ${TEXT_SQL} FROM records WHERE deleted = 0 AND id IN (${keep.map(() => '?').join(',')})`)
    .bind(...keep.map((k) => k.id)).all<any>();
  const byId = new Map((rows.results as any[]).map((r) => [`${r.register}:${r.id}`, r]));
  return keep.map((k) => { const r = byId.get(`${k.r}:${k.id}`); return r ? toHit(r, k.s) : null; }).filter((x): x is SemHit => !!x).slice(0, max);
}
