import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isEarlier, pdcaOf } from '../../shared/pdca';

const T = '2026-12-22';
const rows: [string, string, Record<string, unknown>, string | null, string?][] = [
  ['finished year, closed', 'AUD', { plan_date: '2025-03-01', status: 'Conducted' }, 'DONE'],
  ['finished year, still open in Excel', 'FND', { issue_date: '2025-03-01', status: 'Open' }, 'DONE'],
  ['cancelled', 'AUD', { plan_date: '2026-01-01', status: ' cancelled ' }, 'DONE'],
  ['audit closed', 'AUD', { plan_date: '2026-01-01', actual_date: '2026-01-02', status: 'Closed', ncr_status: 'Open' }, 'DONE'],
  ['audit postponed', 'AUD', { plan_date: '2026-01-01', status: 'Postponed' }, 'PLAN', 'New date'],
  ['audit without dates', 'AUD', { status: 'Planned' }, 'PLAN', 'Planned date'],
  ['audit today', 'AUD', { plan_date: T, status: 'Planned' }, 'PLAN', 'Planned date'],
  ['audit late', 'AUD', { plan_date: '2026-12-21', status: 'Planned' }, 'DO', 'Audit is overdue'],
  ['audit with open findings by text', 'AUD', { plan_date: '2026-05-01', actual_date: '2026-05-01', status: 'Conducted', obs_status: '2 Open / 1 Closed' }, 'ACT', 'Findings still open'],
  ['audit with open findings by count', 'AUD', { plan_date: '2026-05-01', actual_date: '2026-05-01', status: 'Conducted', open_findings: 1 }, 'ACT', 'Findings still open'],
  ['0 Open / 2 Closed means no open finding', 'AUD', { plan_date: '2026-05-01', actual_date: '2026-05-01', status: 'Conducted', ncr_status: '0 Open / 2 Closed' }, 'DONE'],
  ['training planned', 'TRN', { plan_date: '2026-12-30', status: 'Planned' }, 'PLAN', 'Planned date'],
  ['training late', 'TRN', { plan_date: '2026-12-01', status: 'Planned' }, 'DO', 'Training is overdue'],
  ['training without evaluation', 'TRN', { plan_date: '2026-05-01', actual_date: '2026-05-01', status: 'Conducted', evaluation: 'No' }, 'CHECK', 'Effectiveness check'],
  ['training evaluated', 'TRN', { plan_date: '2026-05-01', actual_date: '2026-05-01', status: 'Conducted', evaluation: 'Attached' }, 'DONE'],
  ['training with feedback', 'TRN', { plan_date: '2026-05-01', actual_date: '2026-05-01', feedback_pct: 90 }, 'DONE'],
  ['open AFI', 'FND', { finding_type: 'AFI', issue_date: '2026-05-01', status: 'Open' }, 'ACT', 'Decide on the improvement'],
  ['closed NCR without root cause', 'FND', { finding_type: 'NCR', issue_date: '2026-05-01', status: 'Closed', corrective_action: 'x' }, 'ACT', 'Root cause and action missing'],
  ['a closed NCR of this year without an effectiveness result is in Check', 'FND', { finding_type: 'NCR', issue_date: '2026-05-01', status: 'Closed', root_cause: 'x', corrective_action: 'x' }, 'CHECK', 'Effectiveness check'],
  ['closed NCR, result pending', 'FND', { finding_type: 'NCR', issue_date: '2026-05-01', status: 'Closed', root_cause: 'x', corrective_action: 'x', effectiveness_result: 'Pending' }, 'CHECK', 'Effectiveness check'],
  ['closed, not effective', 'FND', { finding_type: 'OBSERVATION', issue_date: '2026-05-01', status: 'Closed', effectiveness_result: 'Not effective' }, 'ACT', 'New corrective action'],
  ['closed observation', 'FND', { finding_type: 'OBSERVATION', issue_date: '2026-05-01', status: 'Closed' }, 'DONE'],
  ['open without any action', 'FND', { finding_type: 'NCR', issue_date: '2026-05-01', status: 'Open' }, 'ACT', 'Correction, root cause and action'],
  ['NCR without root cause', 'FND', { finding_type: 'NCR', issue_date: '2026-05-01', status: 'Open', correction: 'x' }, 'ACT', 'Root cause'],
  ['NCR without corrective action', 'FND', { finding_type: 'NCR', issue_date: '2026-05-01', status: 'Open', correction: 'x', root_cause: 'x' }, 'ACT', 'Corrective action'],
  ['open with everything', 'FND', { finding_type: 'NCR', issue_date: '2026-05-01', status: 'Open', corrective_action: 'x', root_cause: 'x' }, 'ACT', 'Evidence and closing'],
  ['feedback closed', 'CFB', { id_date: '2026-05-01', status: 'Closed' }, 'DONE'],
  ['complaint without action', 'CFB', { id_date: '2026-05-01', sub_category: 'Complaint' }, 'ACT', 'Action'],
  ['other feedback', 'CFB', { id_date: '2026-05-01', sub_category: 'Achievements' }, 'CHECK', 'Review'],
  ['CAPA closed', 'CAI', { status: 'CLOSED' }, 'DONE'], ['CAPA open', 'CAI', { status: 'OPEN' }, 'ACT', 'Action in progress'],
  ['risk without mitigation', 'RSK', { status: 'Open' }, 'PLAN', 'Mitigation'], ['risk with mitigation', 'RSK', { status: 'Open', mitigation: 'x' }, 'DO', 'Mitigation in progress'], ['risk closed', 'RSK', { status: 'Closed' }, 'DONE'],
  ['opportunity without action', 'OPP', { status: 'Open' }, 'PLAN', 'Action'], ['opportunity with action', 'OPP', { status: 'Ongoing', action: 'x' }, 'DO', 'Action in progress'],
  ['lesson without action', 'LLR', { date: '2026-05-01', status: 'Open' }, 'PLAN', 'Action'], ['lesson with action', 'LLR', { date: '2026-05-01', status: 'Open', action: 'x' }, 'ACT', 'Apply the lesson'], ['lesson implemented', 'LLR', { date: '2026-05-01', status: 'Implemented' }, 'DONE'],
  ['MRM action done', 'MRA', { status: 'Completed' }, 'DONE'], ['MRM action late', 'MRA', { status: 'Open', target: '2026-12-21' }, 'DO', 'Action is overdue'], ['transition without target', 'ITT', { status: 'Not started' }, 'DO', 'Action in progress'],
  ['other register', 'RFI', { status: 'Open' }, null],
];
for (const [name, code, d, step, waits] of rows) test(name, () => { const p = pdcaOf(code, d, T); assert.equal(p?.step ?? null, step); if (waits !== undefined) assert.equal(p!.waits, waits); });

test('after the turn of the year: a finding of 2026 stays open, an open audit of 2026 is counted apart', () => {
  const N = '2027-01-05', f = { finding_type: 'NCR', issue_date: '2026-05-01', status: 'Open' }, a = { plan_date: '2026-05-01', status: 'Planned' };
  assert.equal(pdcaOf('FND', f, N)!.step, 'ACT'); assert.equal(isEarlier('FND', f, N), false);
  assert.equal(pdcaOf('AUD', a, N), null); assert.equal(isEarlier('AUD', a, N), true);
  assert.equal(isEarlier('AUD', { ...a, actual_date: '2026-05-02' }, N), false); assert.equal(isEarlier('AUD', a, T), false);
});
