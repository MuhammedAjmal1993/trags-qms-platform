import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FULL, testApp, without } from '../testkit/app';
import { linkRoutes } from '../../worker/routes/links';
import { recordRoutes } from '../../worker/routes/records';
import { changesData } from '../../worker/cache';

const app = () => { const t = testApp([['/api/links', linkRoutes], ['/api', recordRoutes]]); return { ...t, links: async (id: number) => (await t.call('GET', `/api/links/${id}`)).body, clear: (code: string) => t.raw.prepare('UPDATE records SET deleted = 1 WHERE register = ?').run(code) }; };
const aud = (n: string, o = {}) => ({ uid: `${n}-01-26`, primary: 'QMS', sub_category: 'Audit', report_no: `IAR-${n}-26`, won: '1010010', plan_date: '2026-03-01', ...o });
const fnd = (rep: string, no: string, o = {}) => ({ uid: '001-02-26', primary: 'QMS', sub_category: 'Audit', report_no: rep, finding_no: no, finding_type: 'OBSERVATION', won: '1010010', issue_date: '2026-03-02', description: `Text of ${no}`, status: 'Open', ...o });
const rsk = (n: string, o = {}) => ({ uid: `${n}-03-26`, primary: 'QMS', won: '1010010', id_date: '2026-03-01', description: `Risk ${n}`, status: 'Open', ...o });
const ids = (l: any[]) => l.map((x) => x.record?.id);

test('a link made on one record shows on both, with its own wording', async () => {
  const t = app(), [f] = await t.add('FND', [fnd('R-1', 'OBS-1')]), [r] = await t.add('RSK', [rsk('001')]);
  const p = await t.call('POST', '/api/links', { from: f, to: r, kind: 'risk', note: ' seen on site ' }); assert.equal(p.status, 200, p.body.error);
  const a = await t.links(f), b = await t.links(r);
  assert.deepEqual([a.to[0].label, a.to[0].record.id, a.to[0].record.no, a.to[0].note, a.from.length], ['Risk', r, '001-03-26', 'seen on site', 0]);
  assert.deepEqual([b.from[0].label, b.from[0].record.id, b.from[0].record.no, b.from[0].record.text, b.to.length], ['Risk seen from', f, 'R-1 / OBS-1', 'Text of OBS-1', 0]);
  assert.equal((t.raw.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'link.add'").get() as any).n, 1);
  assert.equal((await t.call('DELETE', `/api/links/${p.body.id}`)).status, 200); assert.equal((await t.links(f)).to.length, 0); assert.equal((await t.call('DELETE', `/api/links/${p.body.id}`)).status, 404);
});
test('wrong links are refused', async () => {
  const t = app(), [f, g] = await t.add('FND', [fnd('R-1', 'OBS-1'), fnd('R-1', 'OBS-2')]), [r] = await t.add('RSK', [rsk('001')]);
  const post = async (from: any, to: any, kind: any) => (await t.call('POST', '/api/links', { from, to, kind })).status;
  assert.equal(await post(f, r, 'risk'), 200); assert.equal(await post(f, r, 'risk'), 409); assert.equal(await post(f, f, 'related'), 400); assert.equal(await post(f, r, 'friend'), 400); assert.equal(await post(f, r, 'toString'), 400); assert.equal(await post(f, 999, 'risk'), 404); assert.equal(await post(f, 'x', 'risk'), 400);
  assert.equal(await post(f, g, 'related'), 200); assert.equal(await post(g, f, 'related'), 409, 'related is the same in both directions');
});
test('an audit shows its findings without a stored link; two audits with one number are both shown', async () => {
  const t = app(), [a, b, x] = await t.add('AUD', [aud('10'), aud('11', { report_no: ' iar-10-26 ' }), aud('1')]), [f, g] = await t.add('FND', [fnd('IAR-10-26', 'OBS-1'), fnd('IAR-10-26', 'OBS-2')]);
  assert.deepEqual(ids((await t.links(a)).to), [f, g]); assert.deepEqual((await t.links(a)).to.map((r: any) => [r.auto, r.label, r.link]), [[true, 'Findings raised', null], [true, 'Findings raised', null]]);
  assert.deepEqual(ids((await t.links(f)).from), [a, b]); assert.deepEqual((await t.links(x)).to, [], 'IAR-1-26 is not IAR-10-26');
});
test('after a register is loaded again the link leads to the new record, seen from both sides', async () => {
  for (const reload of ['RSK', 'AUD'] as const) {
    const t = app(), rows = reload === 'RSK' ? [rsk('001')] : [aud('5')], [f] = await t.add('FND', [fnd('R-1', 'OBS-1')]), [r] = await t.add(reload, rows);
    await t.call('POST', '/api/links', { from: f, to: r, kind: 'related' }); t.clear(reload);
    assert.deepEqual([(await t.links(f)).to[0].gone, (await t.links(f)).to[0].record], [true, null], 'shown as gone, not hidden'); assert.match((await t.links(f)).to[0].key, /001-03-26|5-01-26/);
    const [n] = await t.add(reload, rows); assert.notEqual(n, r);
    const a = (await t.links(f)).to[0], b = (await t.links(n)).from[0];
    assert.deepEqual([a.record.id, a.gone, a.unclear, b.record.id, b.unclear], [n, false, false, f, false]);
    assert.equal((await t.call('POST', '/api/links', { from: f, to: n, kind: 'related' })).status, 409, 'the same link on the new record');
  }
});
test('findings of one report share the UID, and the link still leads to the right one', async () => {
  const t = app(), rows = [fnd('R-1', 'OBS-1'), fnd('R-1', 'OBS-2'), fnd('R-1', 'OBS-3')], old = await t.add('FND', rows), [r] = await t.add('RSK', [rsk('001')]);
  await t.call('POST', '/api/links', { from: old[1], to: r, kind: 'risk' }); t.clear('FND'); const now = await t.add('FND', [...rows].reverse());
  assert.deepEqual(ids((await t.links(r)).from), [now[1]]); assert.deepEqual((await Promise.all(now.map((i) => t.links(i)))).map((x) => x.to.length), [0, 1, 0]);
});
test('a number that two records carry is shown as unclear and never picked', async () => {
  const t = app(), [f] = await t.add('FND', [fnd('R-1', 'OBS-1')]), [r] = await t.add('RSK', [rsk('001')]);
  await t.call('POST', '/api/links', { from: f, to: r, kind: 'risk' }); t.clear('RSK'); await t.add('RSK', [rsk('001'), rsk('001', { description: 'other' })]);
  const x = (await t.links(f)).to[0]; assert.deepEqual([x.unclear, x.record, x.gone], [true, null, false]);
});
test('a record that lives keeps its links for itself, also when another one has the same number', async () => {
  const t = app(), [f] = await t.add('FND', [fnd('R-1', 'OBS-1')]), [r, s] = await t.add('RSK', [rsk('001'), rsk('001')]);
  await t.call('POST', '/api/links', { from: f, to: r, kind: 'risk' }); assert.equal((await t.links(r)).from.length, 1); assert.equal((await t.links(s)).from.length, 0);
});
test('training: a finding number that only one finding has, or report and finding number together', async () => {
  const t = app(), [a, b, c] = await t.add('FND', [fnd('IAR-1-26', 'OBS-1'), fnd('IAR-2-26', 'OBS-1'), fnd('IAR-2-26', '26/NCR/0009')]);
  const T = (n: string, ref: string) => ({ uid: `${n}-14-26`, primary: 'QMS', sub_category: 'Training', won: '1010010', plan_date: '2026-05-01', subject: 'S', finding_ref: ref });
  const tr = await t.add('TRN', [T('1', 'OBS-1'), T('2', 'iar-2-26 / OBS-1'), T('3', '26/NCR/0009'), T('4', 'IAR-2-26/OBS-1'), T('5', '001-02-26'), T('6', 'N/A'), T('7', 'IAR-9-26 OBS-1')]);
  assert.deepEqual(ids((await t.links(a)).to), []); assert.deepEqual(ids((await t.links(b)).to), [tr[3]]); assert.deepEqual(ids((await t.links(c)).to), [tr[2]]);
  assert.deepEqual((await Promise.all(tr.map(async (i) => ids((await t.links(i)).from)))), [[], [], [c], [b], [], [], []]);
  const u = (await t.call('GET', '/api/links/unmatched?register=TRN')).body; assert.deepEqual(u.map((x: any) => [x.no, x.matches]), [['1-14-26', 2], ['2-14-26', 0], ['5-14-26', 0], ['7-14-26', 0]]);
  assert.deepEqual((await t.call('GET', `/api/links/unmatched?register=TRN&after=${tr[1]}`)).body.length, 2);
});
test('risk by its UID, corrective action by report and finding number', async () => {
  const t = app(), [f, g] = await t.add('FND', [fnd('R-1', 'OBS-1', { risk_ref: '001-03-26' }), fnd('R-1', 'OBS-2', { risk_ref: '009-03-26' })]), [r] = await t.add('RSK', [rsk('001')]), [x] = await t.add('CAI', [{ report_ref: 'R-1', finding_no: 'obs-1', action: 'Do it', status: 'OPEN', date: '2026-04-01' }]);
  assert.deepEqual((await t.links(f)).to.map((l: any) => [l.kind, l.record.id]), [['action', x], ['risk', r]]); assert.deepEqual((await t.links(g)).to, []); assert.deepEqual(ids((await t.links(r)).from), [f]); assert.deepEqual(ids((await t.links(x)).from), [f]);
  assert.deepEqual((await t.call('GET', '/api/links/unmatched?register=FND')).body.map((l: any) => l.value), ['009-03-26']);
  await t.call('POST', '/api/links', { from: f, to: r, kind: 'risk' }); assert.equal((await t.links(f)).to.filter((l: any) => l.kind === 'risk').length, 1, 'a stored link replaces the same automatic one');
});
test('N/A and other placeholders never link records', async () => {
  const t = app(), V = ['N/A', 'na', '-', '--', 'TBC', 'Nil', 'none', ''];
  const a = await t.add('AUD', V.map((v, i) => aud(String(i), { report_no: v }))), f = await t.add('FND', V.map((v) => fnd(v, 'OBS-1', { risk_ref: v })));
  for (const i of [...a, ...f]) { const l = await t.links(i); assert.deepEqual([l.from, l.to], [[], []]); }
});
test('rights: a register or project the user may not see is only counted', async () => {
  const t = app(), [f] = await t.add('FND', [fnd('IAR-1-26', 'OBS-1', { won: '2350040', primary: 'PROJECT' })]), [r] = await t.add('RSK', [rsk('001', { description: 'SECRET' })]), [a] = await t.add('AUD', [aud('1', { won: '2350040' })]);
  const l = (await t.call('POST', '/api/links', { from: f, to: r, kind: 'risk' })).body.id;
  t.user.permissions = without('plans'); let x = await t.links(f); assert.equal(x.hidden, 1); assert.deepEqual(ids(x.from), [a]); assert.ok(!JSON.stringify(x).includes('SECRET')); assert.equal((await t.call('GET', `/api/links/${r}`)).status, 403); assert.equal((await t.call('DELETE', `/api/links/${l}`)).status, 403);
  t.clear('RSK'); x = await t.links(f); assert.equal(x.hidden, 1); assert.ok(!JSON.stringify(x).includes('001-03-26')); t.raw.exec("UPDATE records SET deleted = 0");
  t.user.permissions = FULL; t.user.wons = ['2350040']; x = await t.links(f); assert.equal(x.hidden, 1); assert.deepEqual(x.to, []); assert.equal((await t.call('GET', `/api/links/${r}`)).status, 404); assert.equal((await t.call('DELETE', `/api/links/${l}`)).status, 404);
  assert.equal((await t.call('POST', '/api/links', { from: f, to: r, kind: 'related' })).status, 404); assert.deepEqual((await t.call('GET', '/api/links/find?register=RSK&q=')).body, []);
  t.user.wons = null; t.user.permissions = { ...FULL, findings: ['view'] }; assert.equal((await t.call('POST', '/api/links', { from: f, to: r, kind: 'related' })).status, 403);
});
test('search finds a record by number or words, and treats % as a character', async () => {
  const t = app(); await t.add('RSK', [rsk('001', { description: 'Late approval, 50% done' }), rsk('002')]);
  const q = async (s: string) => (await t.call('GET', `/api/links/find?register=RSK&q=${encodeURIComponent(s)}`)).body.map((x: any) => x.no);
  assert.deepEqual(await q('approval'), ['001-03-26']); assert.deepEqual(await q('002-03'), ['002-03-26']); assert.deepEqual(await q('%'), ['001-03-26']); assert.equal((await q('')).length, 2); assert.equal((await t.call('GET', '/api/links/find?register=RFI&q=x')).status, 400); assert.equal((await t.call('GET', '/api/links/find?register=ZZZ')).status, 404);
});
test('a link does not make the dashboards old', () => { assert.equal(changesData('POST', '/api/links', 200), false); assert.equal(changesData('DELETE', '/api/links/3', 200), false); assert.equal(changesData('POST', '/api/records/FND', 200), true); });
test('opening the links of one record never reads a whole register', async () => {
  const t = app(), [f] = await t.add('FND', [fnd('R-1', 'OBS-1', { risk_ref: '001-03-26' })]), [r] = await t.add('RSK', [rsk('001')]), [a] = await t.add('AUD', [aud('1', { report_no: 'R-1' })]), [n] = await t.add('TRN', [{ uid: '1-14-26', plan_date: '2026-01-01', subject: 'S', finding_ref: 'R-1/OBS-1' }]), [c] = await t.add('CAI', [{ report_ref: 'R-1', finding_no: 'OBS-1' }]), [k] = await t.add('LLR', [{ uid: '1-05-26', description: 'x', date: '2026-01-01' }]);
  for (const [x, y] of [[f, a], [a, f], [f, k], [n, f]]) await t.call('POST', '/api/links', { from: x, to: y, kind: 'related' });
  t.clear('LLR'); await t.add('LLR', [{ uid: '1-05-26', description: 'x', date: '2026-01-01' }]); t.log.length = 0;
  for (const id of [f, r, a, n, c]) assert.equal((await t.call('GET', `/api/links/${id}`)).status, 200);
  const seen = new Set<string>(); let steps = 0;
  for (const q of t.log.filter((x) => /\brecords\b/.test(x.sql))) for (const s of t.plan(q)) { const m = s.match(/^(SEARCH|SCAN) (r|x|records)\b.*/); if (m) { steps++; assert.match(s, /ix_link_|ix_records_uid|ix_records_key|INTEGER PRIMARY KEY/, `${s}\n${q.sql}`); seen.add(s.match(/ix_\w+|PRIMARY KEY/)![0]); } }
  assert.ok(steps > 20); assert.deepEqual([...seen].sort(), ['PRIMARY KEY', 'ix_link_finding', 'ix_link_report', 'ix_link_risk', 'ix_link_training', 'ix_records_key', 'ix_records_uid']);
});
