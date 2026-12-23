import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REGISTERS } from '../../shared/registers';
import { ADD_REGISTERS, SHORT, hiddenRequired, nextInReport, nextNcr, numberSeries, shortFields } from '../../shared/shortform';
import { recordRoutes } from '../../worker/routes/records';
import { ingestRoutes } from '../../worker/routes/ingest';
import { reviewRoutes } from '../../worker/routes/review';
import { worklistRoutes } from '../../worker/routes/worklist';
import { testApp, without } from '../testkit/app';

const cfg = (c: string) => REGISTERS.find((r) => r.code === c)!, app = () => testApp([['/api', recordRoutes], ['/api/worklist', worklistRoutes]]), T = '2026-12-22';
const F = (x = {}) => ({ primary: 'PROJECT', sub_category: 'Audit', ext_int: 'INTERNAL', won: '2350040', issue_date: '2026-12-01', status: 'Open', description: 'x', finding_type: 'OBSERVATION', report_no: 'IAR-99-26', ...x });
type App = ReturnType<typeof testApp>;
const save = (t: App, code: string, data: object, more = {}) => t.call('POST', `/api/records/${code}`, { data, ...more });

test('every short form key exists in its register', () => { for (const [c, l] of Object.entries(SHORT)) for (const k of l) assert.ok(cfg(c).columns.some((x) => x.key === k), `${c} ${k}`); assert.deepEqual([...ADD_REGISTERS].sort(), Object.keys(SHORT).sort()); });
test('required fields outside the first screen are named until they are filled', () => { assert.deepEqual(hiddenRequired(cfg('FND'), {}, SHORT.FND), ['primary', 'sub_category', 'ext_int', 'won', 'issue_date', 'status']); assert.deepEqual(hiddenRequired(cfg('FND'), F(), SHORT.FND), []); assert.deepEqual(hiddenRequired(cfg('TRN'), {}, SHORT.TRN), ['sub_category']); });
test('a conducted training shows actual date and participants', () => { assert.ok(!shortFields('TRN', { plan_date: '2026-12-30' }, T).includes('actual_date')); for (const v of [{ plan_date: T }, { status: 'Conducted' }, { actual_date: T }]) assert.deepEqual(shortFields('TRN', v, T).slice(-2), ['actual_date', 'participants']); });
test('a survey shows its ten ratings', () => { assert.equal(shortFields('CFB', { sub_category: 'Customer Satisfaction Survey' }, T).filter((k) => /^s\d/.test(k)).length, 10); assert.equal(shortFields('CFB', { sub_category: 'Complaint' }, T).length, SHORT.CFB.length); });
test('the NCR series runs on over the years', () => { assert.equal(nextNcr(['25/225', '26/242', '26/NCR/0019', '21/145A-NCR-01', 'NCR-001/26'], '2027'), '27/243'); assert.equal(nextNcr([], '2026'), '26/1'); });
test('numbers in a report follow the style of the report', () => { assert.equal(nextInReport('OBSERVATION', 'R', ['OBS-001', 'OBS-002', 'AFI-001']), 'OBS-003'); assert.equal(nextInReport('AFI', 'R', ['OBS-1', 'AFI-2']), 'AFI-3'); assert.equal(nextInReport('OBSERVATION', 'TRG-SUR-30-26', []), 'TRG-SUR-30-26'); });

test('audit of a report number: none, one, two; the plan date is never given as issue date', async () => {
  const t = app(), get = async (r: string) => (await t.call('GET', `/api/worklist/audit?report=${encodeURIComponent(r)}`)).body.matches;
  await t.add('AUD', [{ report_no: 'IAR-1-26', plan_date: '2026-03-01', won: '2350040', primary: 'PROJECT', auditor: 'A' }]);
  assert.deepEqual(await get('IAR-9-26'), []); assert.deepEqual(await get('N/A'), []); const m = await get(' iar-1-26 '); assert.equal(m.length, 1); assert.equal(m[0].issue_date, null); assert.equal(m[0].won, '2350040');
  t.raw.prepare("INSERT INTO records (register, report_no, seq, data) VALUES ('AUD','IAR-1-26',9,'{}')").run(); assert.equal((await get('IAR-1-26')).length, 2);
  t.user.permissions = without('audits'); assert.equal((await t.call('GET', '/api/worklist/audit?report=IAR-1-26')).status, 403);
});
test('internal findings get their number on saving', async () => {
  const t = app(), no = async (d: object) => { const r = await save(t, 'FND', d); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.data.finding_no; };
  assert.deepEqual([await no(F()), await no(F()), await no(F({ finding_type: 'AFI' }))], ['OBS-1', 'OBS-2', 'AFI-1']);
  await t.add('FND', [F({ report_no: '26/242', finding_no: '26/242', finding_type: 'NCR' })]);
  assert.equal((await t.call('GET', '/api/worklist/finding-no?type=NCR&date=2027-01-03')).body.value, '27/243');
  const own = await save(t, 'FND', F({ finding_type: 'NCR', report_no: '' })); assert.equal(own.body.data.finding_no, '26/243'); assert.equal(own.body.data.report_no, '26/243');
  assert.equal(await no(F({ finding_type: 'NCR' })), '26/244');
  assert.equal((await t.call('GET', '/api/worklist/finding-no?type=OBSERVATION&report=IAR-99-26')).body.value, 'OBS-3');
});
test('an external finding needs the number of the client', async () => { const t = app(), r = await save(t, 'FND', F({ ext_int: 'EXTERNAL' })); assert.equal(r.status, 400); assert.match(r.body.error, /Finding No/); assert.equal((await save(t, 'FND', F({ ext_int: 'EXTERNAL', finding_no: 'X-1' }))).status, 200); });
test('the same entry sent twice is saved once', async () => {
  const t = app(), d = { subject: 'Topic', primary: 'QMS', sub_category: 'Training', won: '1010010', plan_date: '2026-12-30' }, id = { request_id: 'abcd-1234-efgh' };
  const a = await save(t, 'TRN', d, id), b = await save(t, 'TRN', d, id); assert.equal(a.status, 200, JSON.stringify(a.body)); assert.equal(b.body.id, a.body.id); assert.equal((await t.call('GET', '/api/records/TRN')).body.rows.length, 1);
  t.raw.prepare("INSERT INTO create_requests (id, at) VALUES ('open-request-1', datetime('now'))").run(); assert.equal((await save(t, 'TRN', d, { request_id: 'open-request-1' })).status, 409);
  const f = { request_id: 'fails-first-1' }; assert.equal((await save(t, 'FND', F({ ext_int: 'EXTERNAL' }), f)).status, 400); assert.equal((await save(t, 'FND', F({ ext_int: 'EXTERNAL', finding_no: '7' }), f)).status, 200);
  assert.equal((await save(t, 'CFB', { id_date: T, description: 'x' }, id)).status, 409);
});
test('+ Add offers only registers that have left Excel and that the user may fill', async () => {
  const t = app(), get = async () => (await t.call('GET', '/api/worklist/add')).body.registers;
  assert.deepEqual(await get(), []); t.raw.prepare(`INSERT INTO settings (key, value) VALUES ('app_master', '["AUD","FND","RFI"]')`).run(); assert.deepEqual(await get(), ['FND', 'AUD']);
  t.user.permissions = without('audits'); assert.deepEqual(await get(), ['FND']); t.raw.prepare("UPDATE settings SET value='broken' WHERE key='app_master'").run(); assert.deepEqual(await get(), []);
});
test('a finding accepted from the review queue gets its number too', async () => {
  const t = testApp([['/api', recordRoutes], ['/api/review', reviewRoutes]]);
  const sub = (ref: string) => t.raw.prepare("INSERT INTO submissions (ref, kind, data, photos, status) VALUES (?, 'OBS', '{}', '[]', 'Pending')").run(ref).lastInsertRowid;
  const a = await t.call('POST', `/api/review/${sub('Q-1')}/accept`, { register: 'FND', data: F({ finding_type: 'NCR', report_no: '' }) }); assert.equal(a.status, 200, JSON.stringify(a.body));
  const d = (await t.call('GET', `/api/item/${a.body.record_id}`)).body; assert.equal((d.data || d.record?.data).finding_no, '26/1');
  const x = sub('Q-2'); assert.equal((await t.call('POST', `/api/review/${x}/accept`, { register: 'FND', data: F({ ext_int: 'EXTERNAL' }) })).status, 400);
  assert.equal((t.raw.prepare('SELECT status FROM submissions WHERE id=?').get(x) as any).status, 'Pending');
});
// ---- faults found by the independent review, 23-Dec-2026 ----
test('numbers of clients never move the NCR series', async () => {
  const t = app(); await t.add('FND', [F({ finding_type: 'NCR', report_no: '26/242', finding_no: '26/242' }), F({ ext_int: 'EXTERNAL', report_no: 'C-1', finding_no: '01/2023-OBS-11' }), F({ ext_int: 'EXTERNAL', finding_type: 'NCR', report_no: 'C-2', finding_no: '26/900' })]);
  const r = await save(t, 'FND', F({ finding_type: 'NCR', report_no: '' })); assert.equal(r.body.data.finding_no, '26/243'); assert.equal(nextNcr(['01/2023-OBS-11', '26/5'], '2026'), '26/6');
});
test('the number of a deleted finding is not given again', async () => {
  const t = app(), a = await save(t, 'FND', F({ finding_type: 'NCR', report_no: '' })); t.raw.prepare('UPDATE records SET deleted=1 WHERE id=?').run(a.body.id);
  assert.notEqual((await save(t, 'FND', F({ finding_type: 'NCR', report_no: '' }))).body.data.finding_no, a.body.data.finding_no);
});
test('findings saved at the same moment get different numbers', async () => {
  const t = app(), r = await Promise.all([1, 2, 3, 4].map((i) => save(t, 'FND', F({ finding_type: 'NCR', report_no: `IAR-${i}-26` })))); assert.deepEqual(r.map((x) => x.status), [200, 200, 200, 200]);
  assert.equal(new Set(r.map((x) => x.body.data.finding_no)).size, 4);
  const o = await Promise.all([1, 2, 3].map(() => save(t, 'FND', F()))); assert.deepEqual(o.map((x) => x.body.data?.finding_no).sort(), ['OBS-1', 'OBS-2', 'OBS-3']);
});
test('a refused finding does not use up a number', async () => { const t = app(); t.raw.exec("CREATE TRIGGER stop BEFORE INSERT ON records BEGIN SELECT RAISE(ABORT,'x'); END"); assert.equal((await save(t, 'FND', F())).status, 500); t.raw.exec('DROP TRIGGER stop'); assert.equal((await save(t, 'FND', F())).body.data.finding_no, 'OBS-1'); });
test('an error after the record is stored never leads to a second record', async () => {
  const t = app(), id = { request_id: 'late-failure-1' }; t.raw.exec("CREATE TRIGGER stop BEFORE INSERT ON record_history BEGIN SELECT RAISE(ABORT,'x'); END"); assert.equal((await save(t, 'FND', F(), id)).status, 500); t.raw.exec('DROP TRIGGER stop');
  const b = await save(t, 'FND', F(), id); assert.equal(b.status, 200); assert.equal(b.body.data.finding_no, 'OBS-1'); assert.equal((t.raw.prepare("SELECT COUNT(*) n FROM records WHERE register='FND'").get() as any).n, 1);
});
test('entries changed before the second sending are reported', async () => {
  const t = app(), id = { request_id: 'changed-entry-1' }; await save(t, 'FND', F(), id); assert.ok(!(await save(t, 'FND', F(), id)).body.differs); const r = await save(t, 'FND', F({ description: 'better' }), id); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.differs, true); assert.equal(r.body.data.description, 'x');
});
test('one submission of the review queue becomes one finding', async () => {
  const t = testApp([['/api', recordRoutes], ['/api/review', reviewRoutes]]), id = t.raw.prepare("INSERT INTO submissions (ref, kind, data, photos, status) VALUES ('Q-9','OBS','{}','[]','Pending')").run().lastInsertRowid;
  const r = await Promise.all([1, 2].map(() => t.call('POST', `/api/review/${id}/accept`, { register: 'FND', data: F() }))); assert.deepEqual(r.map((x) => x.status).sort(), [200, 409]); assert.equal((t.raw.prepare("SELECT COUNT(*) n FROM records WHERE register='FND'").get() as any).n, 1);
  const two = t.raw.prepare("INSERT INTO submissions (ref, kind, data, photos, status) VALUES ('Q-10','OBS','{}','[]','Pending')").run().lastInsertRowid; assert.equal((await t.call('POST', `/api/review/${two}/accept`, { register: 'FND', data: F({ finding_no: 'OBS-1' }) })).status, 409);
  assert.equal((t.raw.prepare('SELECT status FROM submissions WHERE id=?').get(two) as any).status, 'Pending');
});
test('PDCA counts an open finding without a date', async () => { const t = app(); await t.add('FND', [F({ finding_no: 'OBS-1', issue_date: '' })]); assert.equal((await t.call('GET', '/api/worklist/pdca')).body.items.length, 1); });
// ---- "Next #" (review of the restored design, 23-Dec-2026): the button shows the number, saving gives it ----
test('a number shown by Next # is given on saving, so two entries never get the same one', async () => {
  const t = app(), ncr = (x = {}) => F({ finding_type: 'NCR', report_no: '', ...x }), shown = (await t.call('GET', '/api/worklist/finding-no?type=NCR&date=2026-12-01')).body.value;
  assert.equal(shown, '26/1'); const b = await save(t, 'FND', ncr()); assert.equal(b.body.data.finding_no, '26/1');
  const a = await save(t, 'FND', ncr({ finding_no: shown, _auto_no: shown })); assert.equal(a.status, 200, JSON.stringify(a.body));
  assert.equal(a.body.data.finding_no, '26/2'); assert.equal(a.body.data.report_no, '26/2'); assert.ok(!('_auto_no' in a.body.data));
});
test('a number typed over the shown one stays as typed, and a stand-alone NCR takes it as report number', async () => {
  const t = app(), r = await save(t, 'FND', F({ finding_type: 'NCR', report_no: '', finding_no: '26/77', _auto_no: '26/1' }));
  assert.equal(r.body.data.finding_no, '26/77'); assert.equal(r.body.data.report_no, '26/77'); assert.ok(!('_auto_no' in r.body.data));
  assert.equal((await save(t, 'FND', F({ finding_no: 'OBS-9' }))).body.data.report_no, 'IAR-99-26');
});
test('a shown number of the wrong series is replaced by the right one', async () => { const r = await save(app(), 'FND', F({ finding_no: '26/1', _auto_no: '26/1' })); assert.equal(r.body.data.finding_no, 'OBS-1'); });
test('Next # in a saved finding gives a free number too', async () => {
  const t = app(), a = await save(t, 'FND', F()), b = await save(t, 'FND', F()); assert.equal(b.body.data.finding_no, 'OBS-2');
  const r = await t.call('PUT', `/api/item/${a.body.id}`, { data: { ...a.body.data, finding_no: 'OBS-2', _auto_no: 'OBS-2' } }); assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.data.finding_no, 'OBS-3'); assert.ok(!('_auto_no' in r.body.data));
  const same = await t.call('PUT', `/api/item/${b.body.id}`, { data: { description: 'y' } }); assert.equal(same.body.data.finding_no, 'OBS-2');
});
test('the shown number belongs to its series: category, report and year', () => {
  const s = (x = {}) => numberSeries(F(x)); assert.notEqual(s(), s({ finding_type: 'NCR' })); assert.notEqual(s(), s({ report_no: 'IAR-98-26' })); assert.equal(s({ finding_type: 'NCR' }), s({ finding_type: 'NCR', report_no: 'IAR-98-26' }));
  assert.notEqual(s({ finding_type: 'NCR' }), s({ finding_type: 'NCR', issue_date: '2027-01-02' })); assert.equal(s({ ext_int: 'EXTERNAL' }), '');
});
test('two findings of one uploaded document that show the same number are both stored', async () => {
  const t = testApp([['/api/ingest', ingestRoutes]]), id = t.raw.prepare("INSERT INTO uploads (filename, kind, status) VALUES ('a.pdf', 'other', 'review')").run().lastInsertRowid;
  const row = (description: string) => ({ register: 'FND', data: F({ description, finding_no: 'OBS-1', _auto_no: 'OBS-1' }) });
  const r = await t.call('POST', `/api/ingest/${id}/apply`, { rows: [row('a'), row('b')] }); assert.deepEqual(r.body.results.map((x: any) => x.action), ['created', 'created'], JSON.stringify(r.body));
  assert.deepEqual((t.raw.prepare("SELECT json_extract(data,'$.finding_no') AS no FROM records WHERE register='FND' ORDER BY id").all() as any[]).map((x) => x.no), ['OBS-1', 'OBS-2']);
});
// ---- second review, 23-Dec-2026 ----
test('a stored number is never emptied when the new category gives none', async () => {
  const t = app(), a = await save(t, 'FND', F());
  const r = await t.call('PUT', `/api/item/${a.body.id}`, { data: { ...a.body.data, finding_type: 'CAR', finding_no: 'OBS-2', _auto_no: 'OBS-2', _no_was: 'OBS-1' } }); assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.data.finding_no, 'OBS-1'); for (const k of ['_auto_no', '_no_was']) assert.ok(!(k in r.body.data), k);
});
test('a change sent again after a lost answer keeps the number it was given', async () => {
  const t = app(), a = await save(t, 'FND', F()), body = { data: { ...a.body.data, finding_no: 'OBS-2', _auto_no: 'OBS-2', _no_was: 'OBS-1' } };
  const put = async () => (await t.call('PUT', `/api/item/${a.body.id}`, body)).body.data.finding_no; assert.deepEqual([await put(), await put(), await put()], ['OBS-2', 'OBS-2', 'OBS-2']);
  // Another entry took the shown number first: the number given instead stays too.
  const b = await save(t, 'FND', F()); await save(t, 'FND', F()); const again = { data: { ...b.body.data, finding_no: 'OBS-4', _auto_no: 'OBS-4', _no_was: 'OBS-3' } };
  const p2 = async () => (await t.call('PUT', `/api/item/${b.body.id}`, again)).body.data.finding_no, first = await p2(); assert.equal(first, 'OBS-5'); assert.equal(await p2(), first);
});
test('an NCR without a date belongs to the series of this year', () => { const y = new Date().getFullYear(), s = (d: string) => numberSeries(F({ finding_type: 'NCR', issue_date: d })); assert.equal(s(''), s(`${y}-05-01`)); });
test('a stand-alone NCR never adds an audit to the plan', async () => {
  const t = app(); for (const x of [{ finding_no: '26/77' }, {}]) assert.equal((await save(t, 'FND', F({ finding_type: 'NCR', report_no: '', ...x }))).status, 200);
  assert.equal((t.raw.prepare("SELECT COUNT(*) AS n FROM records WHERE register='AUD'").get() as any).n, 0);
  await save(t, 'FND', F({ report_no: 'IAR-55-26' })); assert.equal((t.raw.prepare("SELECT COUNT(*) AS n FROM records WHERE register='AUD'").get() as any).n, 1);
});
// ---- third review, 23-Dec-2026 ----
test('an internal NCR without a report number carries its own number, also after a change, a repeat and an upload', async () => {
  const t = testApp([['/api', recordRoutes], ['/api/ingest', ingestRoutes]]), a = await save(t, 'FND', F()), put = async (id: number, data: object) => (await t.call('PUT', `/api/item/${id}`, { data })).body.data;
  const body = { ...a.body.data, finding_type: 'NCR', report_no: '', finding_no: '26/1', _auto_no: '26/1', _no_was: 'OBS-1' };
  for (let i = 0; i < 2; i++) { const d = await put(a.body.id, body); assert.deepEqual([d.finding_no, d.report_no], ['26/1', '26/1'], `sending ${i + 1}`); }
  const b = await save(t, 'FND', F({ finding_type: 'NCR', report_no: 'IAR-9-26', finding_no: '26/50' })); assert.equal((await put(b.body.id, { ...b.body.data, report_no: '' })).report_no, '26/50');
  const id = t.raw.prepare("INSERT INTO uploads (filename, kind, status) VALUES ('a.pdf', 'other', 'review')").run().lastInsertRowid;
  await t.call('POST', `/api/ingest/${id}/apply`, { rows: [{ register: 'FND', data: F({ finding_type: 'NCR', report_no: '', finding_no: '26/900' }) }] });
  assert.equal((t.raw.prepare("SELECT report_no AS r FROM records WHERE json_extract(data,'$.finding_no') = '26/900'").get() as any).r, '26/900');
});
test('an NCR with the number of its report still counts in the audit of the plan', async () => {
  const t = app(); await t.add('AUD', [{ report_no: 'S-1', plan_date: '2026-03-01', won: '2350040', primary: 'PROJECT', sub_category: 'Surveillance', status: 'Conducted' }]);
  await save(t, 'FND', F({ sub_category: 'Surveillance', ext_int: 'EXTERNAL', finding_type: 'NCR', report_no: 'S-1', finding_no: 'S-1' }));
  assert.equal((t.raw.prepare("SELECT num1 AS n FROM records WHERE register='AUD'").get() as any).n, 1);
  await save(t, 'FND', F({ sub_category: 'Surveillance', ext_int: 'EXTERNAL', finding_type: 'NCR', report_no: 'S-2', finding_no: 'S-2' }));
  assert.equal((t.raw.prepare("SELECT COUNT(*) AS n FROM records WHERE register='AUD'").get() as any).n, 2);
});
test('rows of an upload sent twice are stored once, and only failed rows stay for a new try', async () => {
  const t = testApp([['/api/ingest', ingestRoutes]]), up = () => t.raw.prepare("INSERT INTO uploads (filename, kind, status) VALUES ('a.pdf', 'other', 'review')").run().lastInsertRowid, n = () => (t.raw.prepare("SELECT COUNT(*) AS n FROM records WHERE register='FND'").get() as any).n;
  const good = { register: 'FND', data: F({ finding_no: 'OBS-1', _auto_no: 'OBS-1' }) }, id = up();
  const one = await t.call('POST', `/api/ingest/${id}/apply`, { rows: [good], request_id: 'req-00000001' }), two = await t.call('POST', `/api/ingest/${id}/apply`, { rows: [good], request_id: 'req-00000001' });
  assert.equal(n(), 1); assert.equal(two.status, 200); assert.equal(two.body.results[0].id, one.body.results[0].id); await t.call('POST', `/api/ingest/${id}/apply`, { rows: [good] }); assert.equal(n(), 1);
  const id2 = up(), bad = { register: 'FND', data: F({ ext_int: 'EXTERNAL', finding_no: 'x', _auto_no: 'x' }) }, body = { rows: [{ register: 'FND', data: F({ report_no: 'IAR-98-26', finding_no: 'OBS-1', _auto_no: 'OBS-1' }) }, bad], request_id: 'req-00000002' };
  const r = await t.call('POST', `/api/ingest/${id2}/apply`, body); assert.ok(r.body.results[1].error); assert.equal(n(), 2); await t.call('POST', `/api/ingest/${id2}/apply`, body); assert.equal(n(), 2);
  const u = t.raw.prepare('SELECT status, extracted FROM uploads WHERE id = ?').get(id2) as any; assert.equal(u.status, 'review'); assert.equal(JSON.parse(u.extracted).proposals.length, 1);
});
test('a given number clears the note that it is missing', async () => {
  const t = app(), a = await save(t, 'FND', F({ _flags: { finding_no: 'Finding No not stated; enter it.', process: 'Select' } })); assert.deepEqual(a.body.data._flags, { process: 'Select' });
});
