// Fills every field of every packed format with a recognisable value. Used by check.py, which reads the files back.
// Usage: node <bundle> <pack folder> <output folder> [long]   (long: longer texts, to test joined cells)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { unzipSync, zipSync } from 'fflate';
import { fillParts, type Values } from '../../src/lib/formfill';
const [pack, out, long] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const { formats } = JSON.parse(readFileSync(`${pack}/index.json`, 'utf8')); const log: any = {}; let slow = [0, ''] as [number, string];
for (const f of formats) {
  if (!f.form || !['Excel', 'Word'].includes(f.kind)) continue;
  const def = JSON.parse(readFileSync(`${pack}/${f.id}.json`, 'utf8')), parts = unzipSync(readFileSync(`${pack}/${f.id}.bin`));
  for (const [p, h] of Object.entries(def.media)) parts[p] = new Uint8Array(readFileSync(`${pack}/m-${h}.bin`));
  const v: Values = {}; def.fields.forEach((x: any, i: number) => { v[x.key] = x.type === 'check' ? true : x.type === 'date' ? '2026-12-22' : x.type === 'number' ? String(1000 + i) : long && x.type !== 'signature' ? `v${i} a longer entry that needs more room` : `v${i}`; });
  const t = performance.now(); let r;
  try { r = fillParts(parts, { ...def, kind: f.kind }, v); } catch (e: any) { log[f.id] = { error: e.message }; console.log(f.id, e.message); continue; }
  const ms = performance.now() - t; if (ms > slow[0]) slow = [ms, f.id];
  const same = Object.keys(parts).filter((p) => r.parts[p] === parts[p]).length;
  writeFileSync(`${out}/${f.id}.${f.ext}`, zipSync(r.parts, { level: 1 })); log[f.id] = { ms: Math.round(ms), parts: Object.keys(parts).length, same, notPlaced: r.notPlaced, grown: r.grown.length };
}
writeFileSync(`${out}/log.json`, JSON.stringify(log)); console.log(Object.keys(log).length, 'filled, slowest', slow);
