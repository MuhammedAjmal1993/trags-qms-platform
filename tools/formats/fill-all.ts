// Fills every field of every packed format with a recognisable value. Used by check.py, which reads the files back.
// Usage: node <bundle> <pack folder> <output folder> [long | numbers]   (long: longer texts, to test joined cells; numbers: decimals in every text and number field)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { unzipSync, zipSync } from 'fflate';
import { fillParts, type Values } from '../../src/lib/formfill';
const [pack, out, mode] = process.argv.slice(2), long = mode === 'long', NUMS = ['12.5', '8.10', '65', '0', '123456789012', '1234.56', '-3.5']; mkdirSync(out, { recursive: true });
const { formats } = JSON.parse(readFileSync(`${pack}/index.json`, 'utf8')); const log: any = {}; let slow = [0, ''] as [number, string];
for (const f of formats) {
  if (!f.form || !['Excel', 'Word'].includes(f.kind)) continue;
  const def = JSON.parse(readFileSync(`${pack}/${f.id}.json`, 'utf8')), parts = unzipSync(readFileSync(`${pack}/${f.id}.bin`));
  for (const [p, h] of Object.entries(def.media)) parts[p] = new Uint8Array(readFileSync(`${pack}/m-${h}.bin`));
  const v: Values = {}; def.fields.forEach((x: any, i: number) => { v[x.key] = mode === 'numbers' && !['check', 'date', 'signature'].includes(x.type) ? NUMS[i % 7] : x.type === 'check' ? true : x.type === 'date' ? '2026-12-22' : x.type === 'number' ? String(1000 + i) : long && x.type !== 'signature' ? `v${i} a longer entry that needs more room` : `v${i}`; });
  const t = performance.now(); let r;
  try { r = fillParts(parts, { ...def, kind: f.kind }, v); } catch (e: any) { log[f.id] = { error: e.message }; console.log(f.id, e.message); continue; }
  const ms = performance.now() - t; if (ms > slow[0]) slow = [ms, f.id];
  const same = Object.keys(parts).filter((p) => r.parts[p] === parts[p]).length;
  writeFileSync(`${out}/${f.id}.${f.ext}`, zipSync(r.parts, { level: 1 })); log[f.id] = { ms: Math.round(ms), parts: Object.keys(parts).length, same, notPlaced: r.notPlaced, grown: r.grown.length, cut: r.cut };
}
writeFileSync(`${out}/log.json`, JSON.stringify(log)); console.log(Object.keys(log).length, 'filled, slowest', slow);
