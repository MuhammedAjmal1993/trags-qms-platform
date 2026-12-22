// Safety rules of the PC register sync. Run: npm run test:sync
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REGISTERS } from '../../shared/registers';
import ExcelJS from 'exceljs';
import { hasReadingRules, mapSyncHeaders, prepareRows, readSheet, keysOf, overlayFindings, isEarlierSheet, earlierSheet, earlierRows, chunkRows } from './read-rules';

const cfg = (code: string) => REGISTERS.find((r) => r.code === code)!;

test('all synced registers have reading rules; any other register is never uploaded', () => {
  for (const c of ['AUD', 'FND', 'RSK', 'OPP', 'LLR', 'CFB', 'TRN', 'NFI', 'CRT', 'RFI', 'WRR']) assert.equal(hasReadingRules(c), true, c);
  assert.equal(hasReadingRules('PPL'), false);
});

test('audit plan headers of the Excel file are read', () => {
  const h = ['UID', 'Plan Date of Audit', 'Audit Report No.', 'Department/ Function/Process', 'Actual Date of Audit', 'Number of Observation2', 'Month', 'Actual Month'];
  assert.deepEqual(mapSyncHeaders(cfg('AUD'), h), ['uid', 'plan_date', 'report_no', 'process', 'actual_date', 'obs_no', null, null]);
});

test('lesson learnt key column is read', () => {
  assert.deepEqual(mapSyncHeaders(cfg('LLR'), ['Unique Identification numbers (UID)', 'Sub Category', 'LL Brief Description']), ['uid', 'category', 'description']);
});

test('certificate tracker row number column (#) is read so heading rows can be told apart', () => {
  assert.deepEqual(mapSyncHeaders(cfg('CRT'), ['#', 'Certification / Standard', 'Certificate No.', 'Days to Expiry']), ['sn', 'certification', 'cert_no', null]);
});

test('blank cells and dash placeholders are never sent, so website values are never blanked', () => {
  const r = prepareRows('NFI', cfg('NFI'), [{ nfi_no: 'N-1', remarks: null, location: '  ', comments: '-', inspector: '—', itp_no: 'ITP-1' }]);
  assert.deepEqual(r.rows, [{ nfi_no: 'N-1', itp_no: 'ITP-1' }]);
});

test('spaces around text are removed', () => {
  const r = prepareRows('NFI', cfg('NFI'), [{ nfi_no: ' N-1\n', location: 'QIL Lab ' }]);
  assert.deepEqual(r.rows, [{ nfi_no: 'N-1', location: 'QIL Lab' }]);
});

test('rows without a key are not uploaded (they would be added again every time)', () => {
  const r = prepareRows('AUD', cfg('AUD'), [
    { uid: '001-01-26', plan_date: '2026-01-05', process: 'QA/QC' },
    { uid: '001-02-26', plan_date: '2026-02-05', process: 'QA/QC', report_no: 'IAR-2-26' },
  ]);
  assert.equal(r.rows.length, 1);
  assert.equal(r.skipped.noKey, 1);
});

test('a key used on two rows is not uploaded and is named', () => {
  const row = { certification: 'ISO 9001', cert_no: 'C-1', sn: 1 };
  const r = prepareRows('CRT', cfg('CRT'), [row, { ...row, sn: 2 }, { sn: 3, certification: 'ISO 14001', cert_no: 'C-2' }]);
  assert.deepEqual(r.rows.map((x) => x.cert_no), ['C-2']);
  assert.equal(r.skipped.repeatedKey, 2);
  assert.deepEqual(r.repeatedKeys, ['ISO 9001|C-1']);
});

test('certificate tracker heading and legend rows are skipped; row number and public flag are not sent', () => {
  const r = prepareRows('CRT', cfg('CRT'), [
    { sn: 1, certification: 'ISO 9001', cert_no: 'C-1', total_cost: 100 },
    { sn: 'STATUS LEGEND', certification: 'STATUS LEGEND', cert_no: 'STATUS LEGEND' },
    { sn: null, certification: 'TOTAL ESTIMATED CERTIFICATION COST', cert_no: 'TOTAL ESTIMATED CERTIFICATION COST' },
  ]);
  assert.deepEqual(r.rows, [{ certification: 'ISO 9001', cert_no: 'C-1', total_cost: 100 }]);
  assert.equal(r.skipped.notData, 2);
});

test('category words are written as the first data load wrote them', () => {
  const r = prepareRows('RSK', cfg('RSK'), [{ uid: 'R-1', description: 'x', primary: 'PROJECTS', status: 'open', won: '2070036.0' }]);
  assert.deepEqual(r.rows, [{ uid: 'R-1', description: 'x', primary: 'PROJECT', status: 'Open', won: '2070036' }]);
});

test('finding values are written as the first data load wrote them', () => {
  const r = prepareRows('FND', cfg('FND'), [{ report_no: 'R-1', finding_no: '1', primary: 'Project', ext_int: 'External', sub_category: 'SURVEILLANCE', finding_type: 'Obs', nature: 'Negative', criticality: 'low', status: 'closed' }]);
  assert.deepEqual(r.rows, [{ report_no: 'R-1', finding_no: '1', primary: 'PROJECT', ext_int: 'EXTERNAL', sub_category: 'Surveillance', finding_type: 'OBSERVATION', nature: 'NEGETIVE', criticality: 'Low', status: 'Closed' }]);
});

test('a blank status is not replaced by a default', () => {
  const r = prepareRows('FND', cfg('FND'), [{ report_no: 'R-1', finding_no: '1', status: null }]);
  assert.equal('status' in r.rows[0], false);
});

test('a conducted training is marked Conducted; percentages are fractions', () => {
  const r = prepareRows('TRN', cfg('TRN'), [{ uid: 'T-1', subject: 'x', plan_date: '2026-01-01', actual_date: '2026-01-02', feedback_pct: 95, participants: '12' }]);
  assert.equal(r.rows[0].status, 'Conducted');
  assert.equal(r.rows[0].feedback_pct, 0.95);
  assert.equal(r.rows[0].participants, 12);
});

test('template rows with a number but no content are skipped', () => {
  assert.equal(prepareRows('TRN', cfg('TRN'), [{ uid: '049-14-26', primary: 'PROJECT' }]).rows.length, 0);
  assert.equal(prepareRows('LLR', cfg('LLR'), [{ uid: 'L-1', primary: 'PROJECT' }]).rows.length, 0);
  assert.equal(prepareRows('NFI', cfg('NFI'), [{ sl_no: 9, remarks: 'x' }]).rows.length, 0);
});

test('a key already used on an older year sheet is not uploaded (it would overwrite the older record)', () => {
  const older = keysOf('AUD', cfg('AUD'), [{ report_no: 'AA-005 ', plan_date: '2025-07-24' }, { report_no: null, uid: 'x' }]);
  assert.deepEqual([...older], ['AA-005']);
  const r = prepareRows('AUD', cfg('AUD'), [{ report_no: 'AA-005', plan_date: '2026-07-27', uid: 'a' }, { report_no: 'AA-006', plan_date: '2026-07-27', uid: 'b' }], { olderKeys: older });
  assert.deepEqual(r.rows.map((x) => x.report_no), ['AA-006']);
  assert.equal(r.skipped.olderKey, 1);
});

test('finding fields that the first load took from the 5-year register are taken from it again', () => {
  const rows = [
    { uid: '001-02-26', finding_no: 'OBS-1', issue_date: '2026-01-02', process: 'E&I Work', status: 'Closed' },
    { uid: '002-02-26', finding_no: 'OBS-1', issue_date: '2026-01-02', process: 'Estimation' },
  ];
  overlayFindings(rows, [{ uid: '001-02-26', finding_no: 'obs 1', issue_date: '2026-01-02', process: 'Inspection & Testing', status: 'Open', location: null }]);
  assert.deepEqual(rows[0], { uid: '001-02-26', finding_no: 'OBS-1', issue_date: '2026-01-02', process: 'Inspection & Testing', status: 'Closed' });
  assert.equal(rows[1].process, 'Estimation');
});

test('a website correction is kept while the Excel cell still shows the old value', () => {
  const keep = [{ register: 'CRT', key: 'ISO 22000|K-1', field: 'expiry_date', excelValue: '2026-10-17' }];
  const row = { sn: 1, certification: 'ISO 22000', cert_no: 'K-1' };
  assert.equal('expiry_date' in prepareRows('CRT', cfg('CRT'), [{ ...row, expiry_date: '2026-10-17' }], { keep }).rows[0], false);
  assert.equal(prepareRows('CRT', cfg('CRT'), [{ ...row, expiry_date: '2028-01-01' }], { keep }).rows[0].expiry_date, '2028-01-01');
});

test('a sheet is read without creating the empty formatted cells', () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('S');
  ws.addRow(['No', 'Date', 'Note']);
  ws.addRow(['N-1', new Date('2026-03-04T00:00:00Z'), '  ']);
  ws.addRow(['only one value']);
  ws.getCell('A200000').font = { bold: true };
  const rows = readSheet(wb, 'S', 1, ['nfi_no', 'nfi_received', 'remarks']);
  assert.deepEqual(rows, [{ nfi_no: 'N-1', nfi_received: '2026-03-04', remarks: null }]);
  assert.equal(ws.getRow(3).findCell(2), undefined);
});

test('only sheets of earlier years count for reused keys, not scratch sheets', () => {
  const older = (main: string) => ['2025', 'Data-2022-23', 'Sheet2', 'Validation', 'Data-2027', 'Training 2025'].filter((n) => isEarlierSheet(n, main));
  assert.deepEqual(older('Data-2026'), ['2025', 'Data-2022-23', 'Training 2025']);
  assert.equal(isEarlierSheet('Risk Register 2021', 'Risk Register'), true);
  assert.equal(isEarlierSheet('Lesson Learnt-Dept', 'Lesson Learnt Register'), false);
});

test('RFI headers: the CLIENT column is the intervention code, never the client name', () => {
  const h = ['SN', 'CUSTODIAN', 'RFINo.', 'DESCRIPTION', 'CLIENT', 'TRAGS', 'STATUS CODE', 'REMANING RFI', 'PROJECT No.'];
  assert.deepEqual(mapSyncHeaders(cfg('RFI'), h), [null, 'inspector', 'rfi_no', 'activity', 'client_int', 'trags_int', 'status', 'remaining', 'project_no']);
});

test('RFI status words are written as the first load wrote them; a blank status means Open', () => {
  const r = prepareRows('RFI', cfg('RFI'), ['APPROVED', 'Approved With Comments', 'ON GOING', 'open', null].map((status, i) => ({ rfi_no: `R-${i}`, status })));
  assert.deepEqual(r.rows.map((x) => [x.status, x.status_note]), [['Approved', undefined], ['AWC', undefined], ['Open', 'ON GOING'], ['Open', undefined], ['Open', undefined]]);
});

test('empty pre-filled RFI rows are skipped', () => {
  const r = prepareRows('RFI', cfg('RFI'), [{ sn: 1, primary: 'PROJECT', ext_int: 'INTERNAL' }, { sn: 2, rfi_no: 'R-1', primary: 'PROJECTS' }]);
  assert.deepEqual(r.rows, [{ sn: 2, rfi_no: 'R-1', primary: 'PROJECT', status: 'Open' }]);
});

test('an RFI number reused from an older RFI sheet, including Roads, is not uploaded', () => {
  for (const name of ['Roads', 'RFI Register 2025', 'RFI Register 2024']) assert.equal(earlierSheet('RFI', name, 'RFI Register 2026'), true, name);
  assert.equal(earlierSheet('RFI', 'PIVOT', 'RFI Register 2026'), false);
  assert.equal(earlierSheet('FND', 'Sheet2', 'Data-2026'), false);
});

test('welding headers of the Excel file are read', () => {
  const h = ['S.N.', 'Data Input Date', 'Week', 'Name', 'Welder No.', 'No of Joints', 'No of Joints RT Carried Out', 'No of Joints RT Acc', '% of Joints Accepted', "No.of Films RT'd", 'Repair Rate(%)2', 'Linear Meter Welded', 'NDT Rejected (mtr)', 'SIZE OF DEFECT(mm)'];
  assert.deepEqual(mapSyncHeaders(cfg('WRR'), h), [null, 'input_date', 'week', 'welder_name', 'welder_id', 'joints_welded', 'joints_rt', 'joints_acc', null, 'films_rt', null, 'lm_welded', 'lm_rej', 'defect_size']);
});

test('welding rows without figures and the total row are skipped; zeros and blank cells are kept apart', () => {
  const w = { week: 'Week 01', welder_id: 'T-1', won: 2070036 };
  const r = prepareRows('WRR', cfg('WRR'), [
    { ...w, films_rt: 0, joints_welded: 0 },
    { ...w, welder_id: 'T-2', films_rt: 4, films_rej: 0, remarks: null, uid: '2026-01-05' },
    { ...w, welder_id: 'T-3', defect_type: 'Porosity' },
    { welder_id: 10829, films_rt: 31396.4956 },
  ]);
  assert.deepEqual(r.rows.map((x) => x.welder_id), ['T-2', 'T-3']);
  assert.deepEqual(r.rows[0], { week: 'Week 01', welder_id: 'T-2', won: '2070036', films_rt: 4, films_rej: 0 });
});

test('a welding key also used in an earlier year is sent after the older rows, so each matches its own record', () => {
  const w = { week: 'Week 01', welder_id: 'T-1', won: '2070036' };
  const older = earlierRows('WRR', cfg('WRR'), [{ ...w, films_rt: 3, input_date: '2023-01-05' }, { ...w, films_rt: 0, input_date: '2023-01-06' }, { ...w, welder_id: 'T-9', films_rt: 2 }]);
  const r = prepareRows('WRR', cfg('WRR'), [{ ...w, films_rt: 7, input_date: '2026-01-05' }, { ...w, welder_id: 'T-2', films_rt: 1 }], { olderRows: older });
  assert.deepEqual(r.rows.map((x) => [x.welder_id, x.films_rt]), [['T-1', 3], ['T-1', 7], ['T-2', 1]]);
});

test('rows with the same key always travel in the same batch', () => {
  const rows = [1, 2, 3, 4, 5].map((i) => ({ week: 'W', welder_id: i < 3 ? `T-${i}` : 'T-X', won: '1' }));
  assert.deepEqual(chunkRows(cfg('WRR'), rows, 3).map((c) => c.map((r) => r.welder_id)), [['T-1', 'T-2'], ['T-X', 'T-X', 'T-X']]);
});
