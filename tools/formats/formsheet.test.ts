import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawList, drawSheet, groupOf, listFields } from '../../src/lib/formsheet';
import { fileName, fromRecord, recordName, statusOf, type FormatEntry, type FormatForm } from '../../src/lib/formats';

const f: FormatEntry = { id: 'F99', no: '99', variant: '', title: 'Test "Form" A/B', rev: 2, prev: 1, date: '2026-12-22', type: '', disc: '', qsp: '', kind: 'Excel', file: '', note: '', form: 1, nf: 5, ext: 'xlsx' };
const cells = [
  { r: 0, c: 0, cs: 2, t: 'Report No:', in: { k: 'no', y: 'text', a: 1 } }, { r: 1, c: 0, in: { k: 'sig', y: 'signature' } }, { r: 1, c: 1, in: { k: 'sum', y: 'number' } },
  { r: 2, c: 0, t: '☐ Yes ☐ No', bx: ['y', 'n'] }, { r: 2, c: 1, t: 'From ____ to ____', ul: ['a', 'b'] },
];
const form: FormatForm = { id: 'F99', no: '99', title: f.title, rev: 2, date: f.date, sheets: [{ name: 'S', w: [200, 300], h: [20, 60, 20], cells: cells as any }], media: {}, on: [], calc: ['sum'], left: ['b'], map: {},
  fields: [{ key: 'no', label: 'Report No', type: 'text' }, { key: 'sig', label: 'Signature', type: 'signature' }, { key: 'sum', label: 'Total', type: 'number' }, { key: 'y', label: 'Weld ok - Yes', type: 'check' }, { key: 'n', label: 'Weld ok - No', type: 'check' }, { key: 'a', label: 'From', type: 'text' }, { key: 'b', label: 'To', type: 'text' }] };

test('text and values are escaped on the screen form', () => {
  const { html } = drawSheet(f, form, form.sheets[0], { no: '"><img src=x onerror=alert(1)>' });
  assert.doesNotMatch(html, /<img src=x/); assert.match(html, /Test &#34;Form&#34; A\/B/);
});
test('signature and calculated places cannot be typed into', () => {
  const { html } = drawSheet(f, form, form.sheets[0], {});
  assert.doesNotMatch(html, /data-k="sig"|data-k="sum"/); assert.match(html, /ff-sign/); assert.match(html, /ff-calc/);
});
test('every fillable field of a sheet is drawn once and keeps its value', () => {
  const { html } = drawSheet(f, form, form.sheets[0], { y: true, a: '1' });
  for (const k of ['no', 'y', 'n', 'a', 'b']) assert.equal(html.split(`data-k="${k}"`).length, 2, k);
  assert.match(html, /data-k="y"[^>]* checked/); assert.doesNotMatch(html, /data-k="n"[^>]* checked/); assert.match(html, /data-k="b"[^>]*data-hand/);
});
test('a read-only form has no open inputs', () => { const { html } = drawSheet(f, form, form.sheets[0], {}, true); assert.equal((html.match(/<input/g) || []).length, (html.match(/ disabled/g) || []).length); });
test('yes and no of one question belong together', () => { assert.equal(groupOf('Weld ok - Yes'), groupOf('Weld ok - No')); assert.equal(groupOf('Drawing - Rev A'), ''); });
test('the list view holds each field once, in reading order', () => assert.deepEqual(listFields(form.sheets[0], form).map((x) => x.key), ['no', 'sig', 'sum', 'y', 'n', 'a', 'b']));

test('approval counts only for the revision it was given to', () => {
  assert.equal(statusOf(f, {}), 'DRAFT'); assert.equal(statusOf(f, { F99: { rev: 1, status: 'APPROVED', by: '', at: '' } }), 'DRAFT');
  assert.equal(statusOf(f, { F99: { rev: 2, status: 'APPROVED', by: '', at: '' } }), 'APPROVED'); assert.equal(statusOf(f, { F99: { rev: 1, status: 'WITHDRAWN', by: '', at: '' } }), 'WITHDRAWN');
});
test('the file name shows a draft and has no forbidden characters', () => {
  assert.equal(fileName(f, 'DRAFT', 'NCR 01/26'), 'F99, R2 DRAFT - Test -Form- A-B - NCR 01 26.xlsx'); assert.equal(fileName(f, 'APPROVED'), 'F99, R2 - Test -Form- A-B.xlsx');
});
test('a saved form is named by its report number and finds the work order', () => {
  const x = { ...form, fields: [{ key: 'w', label: 'WON:', type: 'text' }, { key: 'p', label: 'Project', type: 'text' }, { key: 'r', label: 'Report No.', type: 'text' }] };
  assert.deepEqual(recordName(x, { w: 'WON 5012345', p: 'P', r: 'IR-01' }), { name: 'IR-01', won: '5012345' }); assert.deepEqual(recordName(x, {}), { name: '', won: '' });
});
test('a finding fills the NCR form, never a signature, and dates only as dates', () => {
  const x: FormatForm = { ...form, id: 'F21', fields: [{ key: 'ncr_no', label: 'NCR No', type: 'text' }, { key: 'date_2', label: 'Date', type: 'date' }, { key: 'client', label: 'Client:', type: 'text' }, { key: 'target_completion_date', label: 'Target', type: 'date' }, { key: 'won', label: 'WON', type: 'signature' }] };
  assert.deepEqual(fromRecord(x, { finding_no: 'NCR-1', issue_date: '2026-12-01T00:00', client: 'C', correction_target: 'next week', won: '5012345' }), { ncr_no: 'NCR-1', date_2: '2026-12-01', client: 'C' });
});
test('the list view draws the same inputs as the paper view, with the same rows for yes and no', () => {
  const keys = (h: string) => [...h.matchAll(/data-k="(\w+)" data-r="([\w.]+)"/g)].map((m) => m[1] + m[2]).sort();
  assert.deepEqual(keys(drawList(form, form.sheets[0], {})), keys(drawSheet(f, form, form.sheets[0], {}).html));
});
