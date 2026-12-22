import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testDb } from '../testkit/d1';
import { REGISTERS } from '../../shared/registers';
import { PRIMARY_REGISTERS, trackOf, trackSql } from '../../shared/track';

test('the register column decides, not the WON', () => {
  assert.equal(trackOf('AUD', { primary: 'QMS', won: '2350040' }), 'QMS');
  assert.equal(trackOf('FND', { primary: 'PROJECT', won: '1010010' }), 'PROJECT');
  assert.equal(trackOf('LLR', { primary: 'Projects' }), 'PROJECT');
  assert.equal(trackOf('OPP', { primary: 'IMS', won: '1010010' }), 'QMS');
  assert.equal(trackOf('AUD', { won: '2350040' }), null); // blank column: not set, not guessed
  assert.equal(trackOf('AUD', { primary: 'other', won: '1010010' }), null);
  assert.equal(trackOf('AUD', { primary: 'QMS\n' }), 'QMS');
  assert.deepEqual([...PRIMARY_REGISTERS].sort(), ['AUD', 'CFB', 'FND', 'KPR', 'LLR', 'OPP', 'RFI', 'RSK', 'TRN']);
});
test('without the column the WON decides, then the register, else not set', () => {
  assert.equal(trackOf('NFI', { won: '2350040' }), 'PROJECT');
  assert.equal(trackOf('NFI', { won: ' 2350040.0\t' }), 'PROJECT');
  assert.equal(trackOf('PPL', { won: '1010010' }), 'QMS');
  assert.equal(trackOf('CRT', {}), 'QMS');
  assert.equal(trackOf('MRA', {}), 'QMS');
  assert.equal(trackOf('CAI', {}), null);
  assert.equal(trackOf('WLD', { won: 'n/a' }), null);
  assert.equal(trackOf('NFI', { won: '23500401' }), null);
});
test('the SQL rule gives the same answer as the code, row by row', () => {
  const t = testDb(), P = [null, '', 'QMS', 'quality', 'IMS', 'PROJECT', 'Projects', ' project ', 'QMS\n', 'PROJECT\u00a0', 'x'], W = [null, '', '1010010', '1010010.0', '2350040', '2350040.0', ' 2350040 ', '235004', '23500401', 'n/a', '2350040/2350041'];
  const ins = t.raw.prepare('INSERT INTO records (register, won, data) VALUES (?,?,?)');
  for (const r of REGISTERS) for (const p of P) for (const w of W) ins.run(r.code, w, JSON.stringify({ primary: p }));
  const rows = t.raw.prepare(`SELECT r.register, r.won, r.data, ${trackSql('r')} AS a, (SELECT ${trackSql()} FROM records WHERE id = r.id) AS b FROM records r`).all() as any[];
  assert.equal(rows.length, REGISTERS.length * P.length * W.length);
  for (const r of rows) { const x = trackOf(r.register, { primary: JSON.parse(r.data).primary, won: r.won }); assert.equal(r.a, x, JSON.stringify(r)); assert.equal(r.b, x); }
});
