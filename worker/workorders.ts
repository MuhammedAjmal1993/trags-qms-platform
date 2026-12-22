// Work order list with its linked records. One pass over the records: four separate searches per work order read
// 1.3 million rows for one page, a quarter of the free plan's daily allowance.
import type { Env } from './lib';
import { byParts } from './cache';

const OPEN = "NOT (LOWER(COALESCE(status,'')) IN ('closed','cancelled') OR (plan_date IS NOT NULL AND plan_date < strftime('%Y','now') || '-01-01'))";
const LINKED = `SELECT won, COUNT(*) AS linked, SUM(CASE WHEN register='FND' AND ${OPEN} THEN 1 ELSE 0 END) AS open_findings,
    SUM(CASE WHEN register='FND' AND UPPER(COALESCE(finding_type,''))='NCR' AND ${OPEN} THEN 1 ELSE 0 END) AS open_ncr, MAX(COALESCE(actual_date, plan_date)) AS last_activity
  FROM records <where> AND won IS NOT NULL GROUP BY won`;
type Linked = { won: string; linked: number; open_findings: number; open_ncr: number; last_activity: string | null };

export async function workOrders(env: Env) {
  const sums = new Map<string, Linked>();
  for (const x of (await byParts(env, LINKED)) as Linked[]) {
    const a = sums.get(x.won);
    sums.set(x.won, a ? { won: x.won, linked: a.linked + x.linked, open_findings: a.open_findings + x.open_findings, open_ncr: a.open_ncr + x.open_ncr, last_activity: (a.last_activity ?? '') > (x.last_activity ?? '') ? a.last_activity : x.last_activity } : x);
  }
  const rows = (await env.DB.prepare('SELECT * FROM work_orders').all<any>()).results, known = new Set(rows.map((r) => r.won));
  const list = rows.map((w) => ({ ...w, linked: 0, open_findings: 0, open_ncr: 0, last_activity: null, ...sums.get(w.won) }));
  const by = (a: string | null, b: string | null) => ((a ?? '') < (b ?? '') ? 1 : (a ?? '') > (b ?? '') ? -1 : 0);
  return {
    workorders: list.sort((a, b) => by(a.last_activity, b.last_activity) || (a.won < b.won ? -1 : 1)),
    unregistered: [...sums.values()].filter((x) => !known.has(x.won)).map(({ won, linked }) => ({ won, linked })).sort((a, b) => b.linked - a.linked || (a.won < b.won ? -1 : 1)),
  };
}
