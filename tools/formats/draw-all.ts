// Draws every screen form and reports fields that no sheet shows, or that are shown twice. Use: node <built file> <pack folder>
import { readFileSync } from 'node:fs';
import { drawList, drawSheet } from '../../src/lib/formsheet';
const dir = process.argv[2], { formats } = JSON.parse(readFileSync(`${dir}/index.json`, 'utf8'));
let n = 0, bad = 0, slow = [0, ''] as [number, string];
for (const f of formats.filter((x: any) => x.form)) {
  const form = JSON.parse(readFileSync(`${dir}/${f.id}.json`, 'utf8')), t = performance.now(), seen: Record<string, number> = {}, list: Record<string, number> = {};
  const count = (h: string, o: Record<string, number>) => { for (const m of h.matchAll(/data-k="([^"]+)"/g)) o[m[1]] = (o[m[1]] || 0) + 1; };
  for (const s of form.sheets) { count(drawSheet(f, form, s, {}).html, seen); count(drawList(form, s, {}), list); }
  const ms = performance.now() - t; if (ms > slow[0]) slow = [ms, f.id];
  const open = form.fields.filter((x: any) => x.type !== 'signature' && !form.calc.includes(x.key)).map((x: any) => x.key); n += open.length;
  const miss = open.filter((k: string) => !seen[k] || !list[k]), twice = open.filter((k: string) => seen[k] > 1 || list[k] > 1);
  if (miss.length || twice.length) { bad++; console.log(f.id, 'not shown:', miss.slice(0, 5).join(', '), 'twice:', twice.slice(0, 5).join(', ')); }
}
console.log(`${n} fields drawn, ${bad} forms with a problem, slowest`, slow);
