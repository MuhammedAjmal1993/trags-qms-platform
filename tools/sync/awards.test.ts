import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REGISTERS } from '../../shared/registers';
import { hasReadingRules, mapSyncHeaders, prepareRows } from './read-rules';

const AWD = REGISTERS.find((r) => r.code === 'AWD')!;
const row = (o: Record<string, unknown>) => prepareRows('AWD', AWD, [{ period: '2026-09-01', winner: 'Welder One', welder_id: 'T-1', emp_no: 1001, won: 2070036, site: ' Site A ', status: 'Selected', ...o }]);

test('award register headings are read', () => {
  assert.equal(hasReadingRules('AWD'), true);
  assert.deepEqual(mapSyncHeaders(AWD, ['Month (YYYY-MM)', 'Welder Name', 'Welder ID', 'EMP No', 'Work Order', 'Project/Site', 'Welder Category', 'Nominator (PM/HEAD)', 'Productivity (1–5)', 'Quality (1–5)', 'Safety & Behaviour (1–5)', 'Total(Auto)', 'Status', 'Month/Year Selected ']),
    ['period', 'winner', 'welder_id', 'emp_no', 'won', 'site', 'craft', 'nominator', 'productivity', 'quality', 'safety', 'total', 'status', 'criteria']);
});
test('a nomination is written as the first data load wrote it', () => {
  assert.deepEqual(row({}).rows, [{ award: 'Welder of the Month', period: '2026-09', date: '2026-09-01', winner: 'Welder One', welder_id: 'T-1', emp_no: '1001', won: '2070036', site: 'Site A', status: 'Selected' }]);
});
test('a month typed as text (2026-09) is read', () => assert.equal(row({ period: '2026-09' }).rows[0].date, '2026-09-01'));
test('the month of selection becomes the reason', () => assert.equal(row({ criteria: '2026-09-01' }).rows[0].criteria, 'Selected for 2026-09'));
test('a blank status is not replaced', () => assert.equal('status' in row({ status: null }).rows[0], false));
test('empty prepared rows, and rows without a month, are not nominations', () => {
  assert.deepEqual(prepareRows('AWD', AWD, [{ total: 0 }, { period: '2026-09-01', total: 0 }, { winner: 'Welder One' }]).rows, []);
});
test('the same welder twice in a month is named, not uploaded', () => {
  const x = { period: '2026-09-01', winner: 'Welder One' };
  assert.deepEqual(prepareRows('AWD', AWD, [x, x]).repeatedKeys, ['Welder of the Month|2026-09|Welder One']);
});
