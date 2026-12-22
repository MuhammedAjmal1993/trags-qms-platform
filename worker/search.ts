// Retrieval for the QA/QC Assistant.
// - ISO QMS document text (doc_chunks) is searched by meaning: each passage has an embedding made by
//   Workers AI in the background; a question is embedded the same way and the closest passages win.
// - Register records and the document register are searched with the terms of a "search plan" that the
//   language model derives from the question (synonyms, register, status, work order).
// Every result carries a link to the exact record or document. Links are built here, never by the model.
import type { Env, SessionUser } from './lib';
import { can } from './lib';
import { MODULE_OF_REGISTER, REGISTERS } from '../shared/registers';

export interface Hit { register: string; name: string; id: number; title: string; sub: string; to: string }
export interface Passage { docId: number; docNo: string | null; title: string; page: number; text: string; score: number }
export interface Plan { registers: string[]; findingType: string; status: '' | 'open' | 'closed' | 'overdue'; won: string; ref: string; year: string; terms: string[] }

const EMBED_MODEL = '@cf/baai/bge-base-en-v1.5';
const QUERY_PREFIX = 'Represent this sentence for searching relevant passages: ';

// Vectors are stored as one signed byte per dimension (unit length x 127).
function pack(v: number[]): Uint8Array {
  const n = Math.hypot(...v) || 1;
  return new Uint8Array(Int8Array.from(v, (x) => Math.max(-127, Math.min(127, Math.round((x / n) * 127)))).buffer);
}
async function embed(env: Env, texts: string[]): Promise<number[][]> {
  const out: any = await env.AI.run(EMBED_MODEL as any, { text: texts } as any);
  return out?.data || [];
}

/** Background job: embeds a few passages that have no vector yet. Reads nothing once all are done. */
export async function embedPending(env: Env, limit = 20): Promise<number> {
  const r = await env.DB.prepare('SELECT id, text FROM doc_chunks WHERE vec IS NULL LIMIT ?').bind(limit).all<{ id: number; text: string }>();
  if (!r.results.length) return 0;
  const vectors = await embed(env, r.results.map((x) => x.text));
  if (vectors.length !== r.results.length) return 0;
  await env.DB.batch(r.results.map((x, i) => env.DB.prepare('UPDATE doc_chunks SET vec = ? WHERE id = ?').bind(pack(vectors[i]), x.id)));
  return r.results.length;
}

async function passages(env: Env, question: string, terms: string[]): Promise<Passage[]> {
  const found = new Map<number, number>();
  try {
    const [qv] = await embed(env, [QUERY_PREFIX + question]);
    if (qv) {
      const q = new Int8Array(pack(qv).buffer);
      const all = await env.DB.prepare('SELECT id, vec FROM doc_chunks WHERE vec IS NOT NULL').all<{ id: number; vec: ArrayBuffer | number[] }>();
      for (const row of all.results) {
        const v = new Int8Array(row.vec instanceof ArrayBuffer ? row.vec : Uint8Array.from(row.vec).buffer);
        let dot = 0;
        for (let i = 0; i < v.length; i++) dot += v[i] * q[i];
        const s = dot / 16129;
        if (s > 0.55) found.set(row.id, s);
      }
    }
  } catch (e) { console.error('assistant embed', e); }
  // Until the background job has embedded the passages (or if the AI is unavailable), match the words.
  if (!found.size && terms.length) {
    const t = terms.slice(0, 5);
    const score = t.map(() => '(LOWER(text) LIKE ?)').join(' + ');
    const r = await env.DB.prepare(`SELECT id, ${score} AS s FROM doc_chunks WHERE s > 0 ORDER BY s DESC LIMIT 5`).bind(...t.map((w) => `%${w}%`)).all<{ id: number; s: number }>();
    for (const x of r.results) found.set(x.id, x.s / (t.length + 1));
  }
  const near = [...found].sort((a, b) => b[1] - a[1]).slice(0, 24);
  if (!near.length) return [];
  const r = await env.DB.prepare(`SELECT k.id, k.document_id AS docId, k.page, k.text, d.doc_no AS docNo, d.title FROM doc_chunks k JOIN documents d ON d.id = k.document_id
    WHERE d.status <> 'Withdrawn' AND k.id IN (${near.map(() => '?').join(',')})`).bind(...near.map((x) => x[0])).all<any>();
  // Close in meaning first; passages that also hold the words of the question move up.
  const stems = [...new Set(question.toLowerCase().match(/[a-z]{3,}/g) || [])].filter((w) => !ASK.has(w)).map((w) => w.replace(/(ies|ied|ing|ed|es|s|e|y)$/, '')).filter((w) => w.length > 2).slice(0, 8);
  const boost = (t: string) => { const l = t.toLowerCase(); return stems.filter((w) => l.includes(w)).length * 0.03; };
  return r.results.map((x) => ({ ...x, score: found.get(x.id)! + boost(x.text) })).sort((a, b) => b.score - a.score).slice(0, 6);
}
const ASK = new Set('the and for are how who what when where which should shall must can could does did has have with from our your this that into will would any all'.split(' '));

export const docLink = (id: number) => `/documents?tab=all&doc=${id}`;

export async function searchDocuments(env: Env, user: SessionUser, question: string, terms: string[], ref: string): Promise<{ hits: Hit[]; passages: Passage[] }> {
  if (!can(user, 'documents', 'view')) return { hits: [], passages: [] };
  const found = await passages(env, question, terms);
  const words = (ref ? [ref.toLowerCase()] : terms).slice(0, 5);
  let listed: any[] = [];
  if (words.length) {
    const score = words.map(() => "(LOWER(COALESCE(d.doc_no,'') || ' ' || d.title) LIKE ?)").join(' + ');
    const r = await env.DB.prepare(`SELECT d.id, d.doc_no, d.title, d.level, r.rev, r.rev_date, ${score} AS s FROM documents d
      LEFT JOIN document_revisions r ON r.document_id = d.id AND r.is_current = 1 WHERE s >= ? ORDER BY s DESC, d.level, d.doc_no LIMIT 5`)
      .bind(...words.map((w) => `%${w}%`), Math.min(2, words.length)).all<any>();
    listed = r.results;
  }
  const hits: Hit[] = [];
  const add = (id: number, title: string, sub: string) => { if (!hits.some((h) => h.id === id)) hits.push({ register: 'DOC', name: 'QMS document', id, title, sub, to: docLink(id) }); };
  for (const p of found.slice(0, 3)) add(p.docId, [p.docNo, p.title].filter(Boolean).join(' '), `page ${p.page}`);
  for (const d of listed) add(d.id, [d.doc_no, d.title].filter(Boolean).join(' '), [`Level ${d.level}`, d.rev && d.rev !== '–' && `Rev ${d.rev}`, d.rev_date].filter(Boolean).join(' · '));
  return { hits: hits.slice(0, 5), passages: found };
}

const NAME = new Map(REGISTERS.map((r) => [r.code, r.name]));
const CLOSED = "('closed','cancelled','completed','done','verified','implemented','conducted','approved','inactive')";
// The largest registers are read only when the question is about them (free daily read allowance).
const HEAVY = new Set(['RFI', 'WRR', 'PHO']);

export async function searchRecords(env: Env, user: SessionUser, p: Plan): Promise<{ hits: Hit[]; total: number }> {
  const allowed = Object.entries(MODULE_OF_REGISTER).filter(([, m]) => can(user, m, 'view')).map(([r]) => r);
  const named = p.registers.filter((r) => allowed.includes(r));
  if (!named.length && !p.won && !p.ref && !p.terms.length) return { hits: [], total: 0 };
  const regs = named.length ? named : allowed.filter((r) => !HEAVY.has(r));
  if (!regs.length) return { hits: [], total: 0 };
  const where = ['deleted = 0', `register IN (${regs.map(() => '?').join(',')})`];
  const args: unknown[] = [...regs];
  if (p.findingType && named.includes('FND')) { where.push('UPPER(finding_type) = ?'); args.push(p.findingType); }
  if (p.status === 'open') where.push(`LOWER(COALESCE(status,'')) NOT IN ${CLOSED}`);
  if (p.status === 'closed') where.push(`LOWER(COALESCE(status,'')) IN ${CLOSED}`);
  if (p.status === 'overdue') { where.push(`LOWER(COALESCE(status,'')) NOT IN ${CLOSED} AND due_date IS NOT NULL AND due_date < ?`); args.push(new Date().toISOString().slice(0, 10)); }
  if (p.won) { where.push('won = ?'); args.push(p.won); }
  if (p.year) { where.push('substr(COALESCE(plan_date, actual_date, close_date),1,4) = ?'); args.push(p.year); }
  if (p.ref) { where.push('(report_no LIKE ? OR uid LIKE ?)'); args.push(`%${p.ref}%`, `%${p.ref}%`); }
  const terms = p.won || p.ref ? [] : p.terms.slice(0, 5);
  const score = terms.length ? terms.map(() => '(LOWER(data) LIKE ?)').join(' + ') : '1';
  const likes = terms.map((w) => `%${w}%`);
  if (terms.length) { where.push(`(${terms.map(() => 'LOWER(data) LIKE ?').join(' OR ')})`); args.push(...likes); }
  const W = where.join(' AND ');
  const res = await env.DB.batch([
    env.DB.prepare(`SELECT COUNT(*) AS n FROM records WHERE ${W}`).bind(...args),
    env.DB.prepare(`SELECT id, register, uid, won, client, status, report_no, finding_type, plan_date, ${score} AS s,
      COALESCE(json_extract(data,'$.description'), json_extract(data,'$.title'), json_extract(data,'$.subject'), json_extract(data,'$.name'), json_extract(data,'$.winner'), '') AS text
      FROM records WHERE ${W} ORDER BY s DESC, COALESCE(plan_date, updated_at) DESC LIMIT 8`).bind(...likes, ...args),
  ]);
  const hits = (res[1].results as any[]).map((r) => ({
    register: r.register, name: NAME.get(r.register) || r.register, id: r.id,
    title: [r.finding_type, r.report_no || r.uid].filter(Boolean).join(' ') || String(r.text || '').slice(0, 60) || `${NAME.get(r.register) || r.register} #${r.id}`,
    sub: [r.won && `WON ${r.won}`, r.client, r.status, r.plan_date, String(r.text || '').slice(0, 140)].filter(Boolean).join(' · '),
    to: `/r/${r.register}?id=${r.id}&year=`,
  }));
  return { hits, total: Number((res[0].results[0] as any)?.n ?? hits.length) };
}
