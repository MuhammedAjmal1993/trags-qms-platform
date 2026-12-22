// Fills the PDF formats with test values. Usage: node <bundle> <pack folder> <output folder>
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fillPdf } from '../../src/lib/formpdf';
const [pack, out] = process.argv.slice(2); mkdirSync(out, { recursive: true });
for (const f of JSON.parse(readFileSync(`${pack}/index.json`, 'utf8')).formats) if (f.form && f.kind === 'PDF') {
  const def = JSON.parse(readFileSync(`${pack}/${f.id}.json`, 'utf8')), v: any = {}; let g = '';
  def.fields.forEach((x: any, i: number) => { const q = def.map[x.key]?.[0]; if (x.type === 'check') { v[x.key] = q?.[0] === 'r' ? q[1] !== g && i % 5 === 0 : true; if (v[x.key] && q?.[0] === 'r') g = q[1]; } else v[x.key] = x.type === 'date' ? '2026-12-22' : x.type === 'textarea' ? 'A longer text that needs more than one line in its box. '.repeat(5) : `Value ${i}`; });
  const r = await fillPdf(readFileSync(`${pack}/${f.id}.bin`), def, v); writeFileSync(`${out}/${f.id}.pdf`, r.file); console.log(f.id, 'left', def.left, 'not placed', r.notPlaced);
}
