import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthlyReport, type MonthlyInput } from '../../shared/monthly';

let id = 0; const row = (o: Record<string, unknown>) => ({ id: ++id, ...o });
const aud = (kind: string, plan: string, actual?: string, o = {}) => row({ sub_category: kind, plan_date: plan, actual_date: actual, ...o });
const fnd = (type: string, date: string, o = {}) => row({ finding_type: type, issue_date: date, sub_category: 'Surveillance', status: 'Open', ...o });
const input = (rows: Partial<MonthlyInput['rows']>, o: Partial<MonthlyInput> = {}): MonthlyInput => ({ month: '2026-11', cutoff: '2026-12-06', baseline: null, ...o, rows: { AUD: [], FND: [], TRN: [], CFB: [], NFI: [], LLR: [], AWD: [], WRR: [], RFI: [], ...rows } });
const figs = (rows: Partial<MonthlyInput['rows']>, o: Partial<MonthlyInput> = {}) => monthlyReport(input(rows, o)).figures;
const v = (f: any, k: string) => { if (!(k in f)) throw new Error('no figure ' + k); return f[k].value; };

test('audits: conducted by actual date up to the cut-off, planned is conducted plus still open', () => {
  const f = figs({ AUD: [aud('Audit', '2026-11-05', '2026-11-06'), aud('Surveillance', '2026-11-30', '2026-12-07'), aud('QWA', '2026-10-30', '2026-11-02'), aud('Audit', '2026-12-05')] });
  assert.deepEqual([v(f, 'audits.planned'), v(f, 'audits.conducted'), v(f, 'audits.audit.conducted'), v(f, 'audits.qwa.conducted'), v(f, 'audits.pending')], [3, 2, 1, 1, 1]);
  assert.equal(v(f, 'audits.completion'), 2 / 3);
});
test('an audit moved to next month stays planned when it was in the plan saved on the 1st', () => {
  const moved = aud('Audit', '2026-12-30'), done = aud('Audit', '2026-11-05', '2026-11-05');
  assert.equal(v(figs({ AUD: [moved, done] }), 'audits.planned'), 1);
  assert.equal(v(figs({ AUD: [moved, done] }, { baseline: [moved.id, done.id] }), 'audits.planned'), 2);
});
test('a cancelled audit is not planned', () => assert.equal(v(figs({ AUD: [aud('Audit', '2026-11-05', undefined, { status: 'Cancelled' })] }), 'audits.planned'), 0));
test('findings by type and source; spelling of the source does not matter', () => {
  const f = figs({ FND: [fnd('NCR', '2026-11-01', { sub_category: 'Inspection' }), fnd('OBSERVATION', '2026-11-30', { sub_category: 'AUDIT ' }), fnd('AFI', '2026-11-10', { sub_category: 'Audit' }), fnd('OFI', '2026-11-10'), fnd('OBSERVATION', '2026-10-31')] });
  assert.deepEqual(['total', 'ncr', 'obs', 'afi', 'audit', 'operational'].map((k) => v(f, 'findings.' + k)), [4, 1, 1, 2, 2, 2]);
});
test('a finding closed after the cut-off is still open in the report', () => {
  const f = figs({ FND: [fnd('OBS', '2026-11-02', { status: 'Closed', closeout_date: '2026-12-05' }), fnd('OBS', '2026-11-02', { status: 'Closed', closeout_date: '2026-12-08' }), fnd('NCR', '2026-11-03', { status: 'Closed' })] });
  assert.deepEqual([v(f, 'findings.closed'), v(f, 'findings.open'), v(f, 'findings.closure')], [2, 1, 2 / 3]);
});
test('trend: NCR and observations of the last six months, across a new year', () => {
  const r = monthlyReport(input({ FND: [fnd('NCR', '2026-11-02'), fnd('AFI', '2026-11-02'), fnd('OBS', '2026-08-31'), fnd('OBS', '2026-07-31')] }, { month: '2027-01', cutoff: '2027-02-06' }));
  assert.deepEqual(r.lists.trend.map((x) => [x.label, x.value]), [['Aug', 1], ['Sep', 0], ['Oct', 0], ['Nov', 1], ['Dec', 0], ['Jan', 0]]);
});
test('change against last month; no percentage when last month was zero', () => {
  assert.equal(v(figs({ FND: [fnd('NCR', '2026-10-02'), fnd('NCR', '2026-10-03'), fnd('NCR', '2026-11-03')] }), 'findings.change'), -0.5);
  assert.equal(v(figs({ FND: [fnd('NCR', '2026-11-03')] }), 'findings.change'), null);
});
test('training: held, people and planned but not yet held', () => {
  const t = (plan: string, actual: string | undefined, n?: number, process = 'HR') => row({ plan_date: plan, actual_date: actual, participants: n, process, subject: 'Topic', status: actual ? 'Conducted' : '' });
  const r = monthlyReport(input({ TRN: [t('2026-11-30', '2026-11-30', 20), t('2026-08-15', '2026-11-21', 15, 'Store'), t('2026-11-30', undefined), t('2026-11-30', '2026-12-10', 9)] }));
  assert.deepEqual(['planned', 'held', 'people', 'pending', 'functions'].map((k) => v(r.figures, 'training.' + k)), [4, 2, 35, 2, 2]);
  assert.equal(v(r.figures, 'training.average'), 17.5);
  assert.deepEqual(r.lists.sessions.map((s) => s.value), [20, 15]);
});
const w = (m: string, o = {}) => ({ m, site: 'Fab.Shop', joints: 100, inch: 250.5, rt: 842, acc: 834, films: 2785, rej: 14, circ: 240000, rep: 24, ...o });
test('welding: joint, film and linear repair rates', () => {
  const f = figs({ WRR: [w('2026-11')] });
  assert.equal(v(f, 'weld.joint_rate'), 8 / 842); assert.equal(v(f, 'weld.film_rate'), 14 / 2785); assert.equal(v(f, 'weld.linear_rate'), 24 / 240000); assert.equal(v(f, 'weld.rejected'), 8);
});
test('without welding rows for the month the latest month is used and named', () => {
  const r = monthlyReport(input({ WRR: [w('2026-09', { joints: 1 }), w('2026-10', { joints: 7 })] }));
  assert.equal(r.figures['weld.joints'].value, 7); assert.equal(r.figures['weld.joints'].period, '2026-10'); assert.equal(v(r.figures, 'weld.ytd_joints'), 8);
  assert.ok(r.notes.some((n) => n.register === 'WRR' && n.text === 'Data period: October 2026 · Nov pending'));
});
test('welding sites that differ only in capitals or dots are one site; a missing site is named', () => {
  const r = monthlyReport(input({ WRR: [w('2026-11', { site: 'Gasal' }), w('2026-11', { site: 'GASAL', joints: 5 }), w('2026-11', { site: null, joints: 3 })] }));
  assert.deepEqual(r.lists.sites.map((s) => [s.label, s.value]), [['Gasal', 105], ['Site not given', 3]]);
});
test('RFI: approved includes approved with comments; electrical and instrument are E&I', () => {
  const g = (discipline: string, status: string, n: number, m = '2026-07') => ({ m, discipline, status, n });
  const r = monthlyReport(input({ RFI: [g('MECHANICAL', 'Approved', 4441), g('CIVIL', 'AWC', 245), g('ELECTRICAL', 'Rejected', 25), g('INSTRUMENTATION', 'Open', 444, '2026-06')] }));
  assert.equal(v(r.figures, 'rfi.ytd'), 5155); assert.equal(v(r.figures, 'rfi.approved'), (4441 + 245) / 5155); assert.equal(v(r.figures, 'rfi.rejected'), 25 / 5155);
  assert.deepEqual(r.lists.disciplines.map((d) => [d.label, d.value]), [['Mechanical', 4441], ['E&I', 469], ['Civil', 245]]);
  assert.ok(r.notes.some((n) => n.register === 'RFI' && n.text === 'RFI: Jan–Jul · Nov pending'));
});
test('source inspection: raised, inspected and yearly closure; dates typed as text are read', () => {
  const n = (received: string, status: string, tpi: string, actual?: string) => row({ nfi_received: received, status, tpi_status: tpi, required_date: received, actual_date: actual });
  const f = figs({ NFI: [n('02-Nov-26', 'Closed', 'Completed', '10-Nov-26'), n('2026-11-20', 'Open', 'Ongoing'), n('2026-03-01', 'Closed', 'Completed', '2026-03-02'), n('2026-03-01', 'Cancelled', 'Cancelled'), n('2025-03-01', 'Open', 'Ongoing')] });
  assert.deepEqual(['raised', 'raised_closed', 'inspections', 'inspected', 'year_closed', 'year_total'].map((k) => v(f, 'nfi.' + k)), [2, 1, 2, 1, 2, 3]);
});
test('customer feedback of the month and the year', () => {
  const c = (kind: string, date: string) => row({ sub_category: kind, id_date: date, client: 'Client A', description: 'Text' });
  const f = figs({ CFB: [c('Achievements', '2026-11-01'), c('Email Appreciation', '2026-04-01'), c('Customer Satisfaction Survey', '2026-04-02'), c('Warranty Claim', '2026-11-29'), c('Achievements', '2025-11-01')] });
  assert.deepEqual(['month', 'positive', 'surveys', 'claims'].map((k) => v(f, 'feedback.' + k)), [1, 3, 1, 1]);
});
test('awards: nominated, awarded and yearly share', () => {
  const a = (m: string, status: string, site = 'Site A') => row({ award: 'Welder of the Month', date: m + '-01', status, winner: 'W', site, total: 15 });
  const r = monthlyReport(input({ AWD: [a('2026-11', 'Selected'), a('2026-11', 'Nominated'), a('2026-11', 'Nominated', 'Site B'), a('2026-01', 'Selected'), row({ award: 'Client Award', date: '2026-11-10' })] }));
  assert.deepEqual(['nominated', 'selected', 'year_nominated', 'year_selected', 'other'].map((k) => v(r.figures, 'awards.' + k)), [3, 1, 4, 2, 1]);
  assert.deepEqual(r.lists.award_sites.map((s) => [s.label, s.value, s.of]), [['Site A', 1, 2], ['Site B', 0, 1]]);
});
test('a month without any data gives no figure, never 0% or an error', () => {
  const r = monthlyReport(input({}));
  for (const k of ['weld.joint_rate', 'weld.joints', 'rfi.ytd', 'rfi.approved', 'findings.closure', 'audits.completion', 'training.average']) assert.equal(v(r.figures, k), null, k);
  assert.equal(v(r.figures, 'findings.total'), 0);
  assert.ok(Object.values(r.figures).every((f) => f.value === null || Number.isFinite(f.value)));
});
test('each figure lists the records behind it', () => {
  const a = fnd('NCR', '2026-11-02'), b = fnd('OBS', '2026-11-02');
  assert.deepEqual(figs({ FND: [a, b] })['findings.ncr'].ids, [a.id]);
});
test('longer lists end with "Other (n)" so nothing is left out of the total', () => {
  const r = monthlyReport(input({ FND: 'ABCDEFG'.split('').map((p) => fnd('OBS', '2026-11-02', { process: p })) }));
  assert.equal(r.lists.functions.length, 5); assert.deepEqual([r.lists.functions[4].label, r.lists.functions[4].value], ['Other (3)', 3]);
});
