import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fillPdf } from '../../src/lib/formpdf';
const pack = 'public/import/formats';
for (const id of ['F67', 'F244', 'F271', 'F349']) test(`${id}: a form that is empty or only partly filled can be downloaded`, async () => {
  const def = JSON.parse(readFileSync(`${pack}/${id}.json`, 'utf8')), file = readFileSync(`${pack}/${id}.bin`);
  const open = def.fields.filter((f: any) => f.type !== 'signature' && def.map[f.key]);
  assert.ok((await fillPdf(file, def, {})).file.length > 1000);
  for (const f of open.filter((_: any, i: number) => i % 9 === 0)) {
    const r = await fillPdf(file, def, { [f.key]: f.type === 'check' ? true : f.type === 'date' ? '2026-12-22' : 'Text' });
    assert.deepEqual(r.notPlaced, [], f.key);
  }
});
