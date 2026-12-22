import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { monthlyReport, type MonthlyInput } from '../../shared/monthly';
import { monthlyDeck } from '../../shared/monthly-deck';
import { fillPptx, slidesOf } from '../../src/lib/pptxfill';

let id = 0; const row = (o: Record<string, unknown>) => ({ id: ++id, ...o });
const many = (n: number, f: (i: number) => Record<string, unknown>) => Array.from({ length: n }, (_, i) => row(f(i)));
const none: MonthlyInput['rows'] = { AUD: [], FND: [], TRN: [], CFB: [], NFI: [], LLR: [], AWD: [], WRR: [], RFI: [] };
const deck = (rows: Partial<MonthlyInput['rows']>, edits: Record<string, string> = {}, o: Partial<MonthlyInput> = {}) => monthlyDeck(monthlyReport({ month: '2026-11', cutoff: '2026-12-06', baseline: null, ...o, rows: { ...none, ...rows } }), edits);
const master = new Uint8Array(readFileSync('public/report/monthly-master.pptx'));
const full: Partial<MonthlyInput['rows']> = {
  AUD: [...many(9, (i) => ({ sub_category: 'Surveillance', plan_date: '2026-11-10', actual_date: i < 8 ? '2026-11-29' : undefined, report_no: `SUR-${i}`, process: 'Material Control' })), ...many(7, (i) => ({ sub_category: 'Audit', plan_date: '2026-11-12', actual_date: i ? undefined : '2026-11-16', report_no: 'EAR-1', process: 'Calibration' })), row({ sub_category: 'QWA', plan_date: '2026-11-18', actual_date: '2026-11-18', report_no: 'QWA-1', process: 'E&I Work' })],
  FND: [...many(6, () => ({ finding_type: 'OBS', issue_date: '2026-11-16', sub_category: 'Audit', status: 'Open', criticality: 'Medium', process: 'E&I Work' })), ...many(5, () => ({ finding_type: 'AFI', issue_date: '2026-11-16', sub_category: 'Audit', status: 'Open', criticality: 'Low' })), ...many(2, (i) => ({ finding_type: 'NCR', issue_date: '2026-11-01', sub_category: 'Inspection', status: i ? 'Open' : 'Closed', criticality: 'Medium', process: 'QA/QC – Quality' })), ...many(4, () => ({ finding_type: 'OBS', issue_date: '2026-10-16', sub_category: 'Audit', status: 'Open' }))],
  TRN: [...many(3, (i) => ({ plan_date: '2026-11-01', actual_date: i < 2 ? '2026-11-21' : undefined, participants: 15 + i, process: i ? 'HR' : 'Document Control', subject: `Topic ${i}`, conducted_by: 'Trainer', location: 'HO' }))],
  CFB: [row({ sub_category: 'Achievement', id_date: '2026-11-01', client: 'Client A', report_no: '15-CFR-26', description: 'Good work' }), row({ sub_category: 'Warranty Claim', id_date: '2026-11-29', client: 'Client B', report_no: 'L-1', description: 'Blistering' }), row({ sub_category: 'Customer Satisfaction Survey', id_date: '2026-04-19', client: 'Client C' })],
  NFI: [row({ nfi_received: '2026-11-02', required_date: '2026-11-12', status: 'Closed', tpi_status: 'Completed', location: 'India', won: '2410001' }), row({ nfi_received: '2026-11-03', required_date: '2026-11-13', status: 'Open', tpi_status: 'Ongoing', location: 'France', won: '2410001' })],
  LLR: [row({ date: '2026-11-10', description: 'Adhesion failure', situation: 'Interval not controlled', action: '1. Keep a register', issues: 'Recurring failure on tanks', discipline: 'Painting', status: 'Open' })],
  AWD: [...many(5, (i) => ({ award: 'Welder of the Month', date: '2026-10-01', winner: `Welder ${i}`, welder_id: `T-${i}`, site: i ? 'Site A' : 'Site B', total: 15, status: i < 2 ? 'Selected' : 'Nominated' }))],
  WRR: [{ m: '2026-10', site: 'Fab.Shop', joints: 2080, inch: 5232, rt: 800, acc: 798, films: 2700, rej: 4, circ: 240768, rep: 28 }, { m: '2026-10', site: 'Site G', joints: 131, inch: 230, rt: 29, acc: 27, films: 85, rej: 7, circ: 0, rep: 0 }, { m: '2026-01', site: 'Fab.Shop', joints: 10, inch: 10, rt: 100, acc: 100, films: 1, rej: 0, circ: 0, rep: 0 }],
  RFI: [{ m: '2026-07', discipline: 'Mechanical', status: 'Approved', n: 2563 }, { m: '2026-01', discipline: 'Civil', status: 'Rejected', n: 25 }],
};
const T = (d: ReturnType<typeof deck>, k: string) => { if (!(k in d.fill.text)) throw new Error('no field ' + k); const v = d.fill.text[k]; return Array.isArray(v) ? v.join('') : v; };

test('every field of the PowerPoint master is supplied, and nothing is supplied that the master cannot show', () => {
  for (const rows of [full, {}]) { const r = fillPptx(master, deck(rows).fill); assert.deepEqual([r.unknown, r.missing], [[], []]); }
});
test('the wording of the November report', () => {
  const d = deck(full);
  assert.equal(T(d, 'kpi.audits'), '10 / 17'); assert.equal(T(d, 'kpi.audits.sub'), '58.8% plan completion'); assert.equal(T(d, 'audits.conducted.sub'), '8 surveillance · 1 audit · 1 QWA');
  assert.equal(T(d, 'audits.completion.sub'), '7 activities deferred to Dec'); assert.equal(T(d, 'kpi.findings.sub'), '11 audit · 2 operational'); assert.equal(T(d, 'trend.change'), '+100.0% vs Oct');
  assert.equal(T(d, 'badge.summary'), 'Welding = Oct · Awards = Oct · RFI = Jan–Jul (Nov pending)'); assert.equal(T(d, 'badge.weld'), 'Data period: October 2026 · Nov pending');
  assert.equal(T(d, 'weld.rejected.sub'), 'Site G 2 · Fab.Shop 2'); assert.equal(T(d, 'weld.films.sub'), 'of 2,785 films (0.39%)'); assert.equal(T(d, 'weld.linear.sub'), '28 mm of 240,768 mm');
  assert.equal(T(d, 'criticality'), 'Criticality: 0 High · 8 Medium · 5 Low'); assert.equal(T(d, 'findings.ncr.sub'), '1 closed · 1 open'); assert.equal(T(d, 'training.held.sub'), '1 session carried to Dec');
  assert.equal(T(d, 'sites.1'), 'Fab.Shop · 5,232"'); assert.equal(T(d, 'awards.selected.sub'), 'All scored 15 / 15'); assert.equal(T(d, 'footer'), 'TRAGS QA/QC Department · Monthly QA/QC Report · November 2026');
});
test('a falling number uses a real minus sign', () => assert.equal(T(deck({ FND: [...many(4, () => ({ finding_type: 'OBS', issue_date: '2026-10-16' })), row({ finding_type: 'OBS', issue_date: '2026-11-16' })] }), 'trend.change'), '−75.0% vs Oct'));
test('December carries over to January of the next year', () => assert.match(T(deck({ AUD: [row({ sub_category: 'Audit', plan_date: '2026-12-05' })] }, {}, { month: '2026-12', cutoff: '2027-01-06' }), 'audits.completion.sub'), /to Jan$/));
test('a month without any record shows words, not "null", "NaN" or "undefined"', () => {
  const d = deck({}); const all = Object.values(d.fill.text).flat().join('|'); assert.ok(!/null|NaN|undefined|Infinity/.test(all), all);
  assert.equal(T(d, 'audits.completion'), 'n/a'); assert.equal(T(d, 'weld.rate'), 'n/a'); assert.equal(T(d, 'lesson1'), 'No lessons logged in November');
});
test('empty rows of a list are taken off the slide', () => {
  const s = slidesOf(fillPptx(master, deck(full).fill).file); const names = s[6].shapes.map((x) => x.name);
  assert.ok(names.includes('t:sites.2')); assert.ok(!names.some((n) => /sites\.3/.test(n))); assert.ok(!s[9].shapes.some((x) => /lesson2/.test(x.name)));
});
test('a claim is shown in the red place, never as a client recognition', () => {
  const d = deck(full); assert.match(T(d, 'highlights.4'), /Client B/); assert.match(T(d, 'highlights.1'), /Client A/); assert.equal(T(d, 'highlights.2'), ''); assert.equal(T(d, 'highlights.badge'), '1 positive · 1 claim');
});
test('your own words replace the proposed words; figures cannot be typed over', () => {
  const d = deck(full, { 'outcomes.1.text': 'My words', 'awards.note': '', 'kpi.findings': '99' });
  assert.equal(T(d, 'outcomes.1.text'), 'My words'); assert.equal(T(d, 'awards.note'), ''); assert.equal(T(d, 'kpi.findings'), '13');
  const e = d.editable.find((x) => x.key === 'outcomes.1.text')!; assert.equal(e.value, 'My words'); assert.notEqual(e.proposed, 'My words'); assert.equal(e.slide, 3); assert.ok(e.label);
});
test('every editable text is a field of the master', () => { const d = deck(full); for (const e of d.editable) assert.ok(e.key in d.fill.text, e.key); assert.ok(d.editable.length > 20); });
test('the watch-point names only sites above the year-to-date rate', () => { const w = T(deck(full), 'weld.watch'); assert.match(w, /Site G \(2\/29\)/); assert.ok(!/Fab/.test(w)); });
test('each slide has speaker notes with its register and the cut-off', () => { const d = deck(full); for (let n = 1; n <= 10; n++) assert.match(d.fill.notes[n], /06 Dec 2026/); assert.match(d.fill.notes[7], /October 2026/); });
test('decimals from Excel are rounded', () => assert.equal(T(deck({ WRR: [{ m: '2026-11', site: 'A', joints: 10, inch: 5802.7999, rt: 841.9996, acc: 836.9996, films: 1, rej: 0, circ: 1, rep: 0 }] }), 'weld.rt'), '842'));
const trn = (plan: string, held?: string, o = {}) => row({ plan_date: plan, actual_date: held, participants: 5, process: 'HR', subject: 'Topic', ...o });
test('planned is what was held plus what is still open, as in the November report, so it never passes 100%', () => {
  const audit = (plan: string, held?: string) => row({ sub_category: 'Audit', plan_date: plan, actual_date: held, report_no: 'A' });
  const d = deck({ TRN: [trn('2026-08-15', '2026-11-21'), trn('2026-09-15', '2026-11-21'), trn('2026-11-01', '2026-11-01'), trn('2026-11-30')], AUD: [audit('2026-10-05', '2026-11-04'), audit('2026-11-20'), audit('2026-11-03', '2026-10-27')] });
  assert.equal(T(d, 'training.held'), '3 / 4'); assert.equal(T(d, 'training.held.sub'), '1 session carried to Dec'); assert.equal(T(d, 'kpi.people.sub'), '3 of 4 sessions held');
  assert.equal(T(d, 'kpi.audits'), '1 / 2'); assert.equal(T(d, 'kpi.audits.sub'), '50.0% plan completion'); assert.equal(T(d, 'audits.completion.sub'), '1 activity deferred to Dec');
  assert.equal(T(deck({ AUD: Array.from({ length: 5 }, (_, i) => audit(i < 2 ? '2026-11-05' : '2026-09-05', '2026-11-06')) }), 'kpi.audits.sub'), '100.0% plan completion');
});
test('a long lesson tag is shortened on the slide, and kept whole for editing', () => {
  const d = deck({}, { 'lesson1.badge': 'Logged after the client meeting of 30 November' }); assert.equal(T(d, 'lesson1.badge'), 'Logged after the…');
  assert.equal(d.editable.find((e) => e.key === 'lesson1.badge')!.value, 'Logged after the client meeting of 30 November');
});
test('lists longer than the slide end in a line that says how many more there are', () => {
  const winner = (i: number) => ({ award: 'Welder of the Month', date: '2026-10-01', winner: `Welder ${i}`, welder_id: `T-${i}`, site: 'A', total: 15, status: 'Selected' });
  const fb = (i: number, k: string) => ({ sub_category: k, id_date: '2026-11-01', client: `Client ${i}`, report_no: `${i}`, description: 'Good' });
  const d = deck({ TRN: Array.from({ length: 8 }, (_, i) => trn('2026-11-01', '2026-11-02', { participants: 20 - i, subject: `Topic ${i}` })), AWD: many(9, winner), CFB: [...many(5, (i) => fb(i, 'Achievement')), ...many(2, (i) => fb(i + 10, 'Warranty Claim'))], LLR: many(4, (i) => ({ date: '2026-11-03', description: `L${i}` })) });
  assert.deepEqual([T(d, 'sessions.3'), T(d, 'sessions.4'), T(d, 'sessions.4.n'), T(d, 'sessions.4.sub')], ['Topic 2', 'Other (5)', '75', '5 other sessions together']);
  assert.deepEqual([T(d, 'winners.4'), T(d, 'winners.5')], ['Welder 3', '5 more winners']);
  assert.deepEqual([T(d, 'highlights.2'), T(d, 'highlights.3'), T(d, 'highlights.3.text')], ['Client 1 — Achievement', '3 more highlights', 'Client 2, Client 3, Client 4']);
  assert.equal(T(d, 'highlights.4'), 'Client 10 — Warranty Claim (1 more)'); assert.equal(T(d, 'lessons.k1.sub'), '2 of 4 are shown below');
  const five = deck({ TRN: Array.from({ length: 4 }, () => trn('2026-11-01', '2026-11-02')), AWD: many(5, winner) }); assert.equal(T(five, 'sessions.4'), 'Topic'); assert.equal(T(five, 'winners.5'), 'Welder 4');
  const w = (site: string, acc: number) => ({ m: '2026-11', site, joints: 100, inch: 1, rt: 100, acc, films: 1, rej: 0, circ: 1, rep: 0 });
  assert.equal(T(deck({ WRR: [w('A', 90), w('B', 92), w('C', 94), w('D', 96)] }), 'weld.rejected.sub'), 'A 10 · B 8 · 2 others 10');
});
