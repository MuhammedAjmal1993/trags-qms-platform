import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REGISTERS } from '../../shared/registers';
import { ENTRY_DATE, newestEntry } from './freshness';

test('every entry date is a date column of its register', () => {
  for (const [code, key] of Object.entries(ENTRY_DATE)) assert.equal(REGISTERS.find((r) => r.code === code)?.columns.find((c) => c.key === key)?.type, 'date', `${code}.${key}`);
});
test('the newest entry ignores blanks, text and dates after today', () => {
  assert.equal(newestEntry('NFI', [{ nfi_received: '2026-09-28' }, { nfi_received: '2026-09-02' }, {}, { nfi_received: 'TBC' }, { nfi_received: '2027-01-05' }], '2026-12-22'), '2026-09-28');
});
test('dates typed as text are read', () => assert.equal(newestEntry('NFI', [{ nfi_received: '17-Sep-26' }, { nfi_received: '22-Sep-26' }], '2026-12-22'), '2026-09-22'));
test('no dated entry, or a register without an entry date, gives null', () => {
  assert.equal(newestEntry('NFI', [{}], '2026-12-22'), null);
  assert.equal(newestEntry('KPR', [{ x: '2026-01-01' }], '2026-12-22'), null);
});
