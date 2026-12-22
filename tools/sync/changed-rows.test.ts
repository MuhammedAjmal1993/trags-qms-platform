import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REGISTERS } from '../../shared/registers';
import { pickChanged, rowHash } from './changed-rows';

const cfg = (code: string) => REGISTERS.find((r) => r.code === code)!;
const nfi = (no: string, status: string) => ({ nfi_no: no, status });

test('only the row that changed is sent', () => {
  const known = pickChanged(cfg('NFI'), [nfi('N-1', 'Open'), nfi('N-2', 'Open')], {}).next;
  assert.deepEqual(pickChanged(cfg('NFI'), [nfi('N-1', 'Closed'), nfi('N-2', 'Open')], known).send, [nfi('N-1', 'Closed')]);
});
test('a new row is sent', () => {
  const known = pickChanged(cfg('NFI'), [nfi('N-1', 'Open')], {}).next;
  assert.deepEqual(pickChanged(cfg('NFI'), [nfi('N-1', 'Open'), nfi('N-3', 'Open')], known).send, [nfi('N-3', 'Open')]);
});
test('without a record of an earlier upload every row is sent', () => {
  assert.equal(pickChanged(cfg('NFI'), [nfi('N-1', 'Open'), nfi('N-2', 'Open')], {}).send.length, 2);
});
test('a row removed from the file is only reported', () => {
  const known = pickChanged(cfg('NFI'), [nfi('N-1', 'Open'), nfi('N-2', 'Open')], {}).next;
  const r = pickChanged(cfg('NFI'), [nfi('N-2', 'Open')], known);
  assert.deepEqual(r.gone, ['N-1']); assert.deepEqual(r.send, []);
});
test('rows that share a key are sent together, in order, so each matches its own record', () => {
  const [a, b, c] = [{ ...nfi('N-1', 'Closed'), location: 'old' }, { ...nfi('N-1', 'Open'), location: 'new' }, nfi('N-2', 'Open')];
  const known = pickChanged(cfg('NFI'), [a, b, c], {}).next;
  const b2 = { ...b, status: 'Closed' };
  assert.deepEqual(pickChanged(cfg('NFI'), [a, b2, c], known).send, [a, b2]);
});
test('the order of the columns does not count as a change; a value does', () => {
  assert.equal(rowHash({ a: 1, b: 2 }), rowHash({ b: 2, a: 1 }));
  assert.notEqual(rowHash({ a: 1, b: 2 }), rowHash({ a: 1, b: 3 }));
});
