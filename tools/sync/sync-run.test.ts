// Runs the real sync program against a stand-in website and a temporary register folder.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import ExcelJS from 'exceljs';
import { REGISTERS } from '../../shared/registers';

const FILE = '21_Inspection Log Register.xlsx';
let dir: string, server: Server, site: string, program: string;
let calls: { path: string; body: any }[] = [];
let failWrites = false, oldSite = false;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'trags-sync-'));
  program = process.env.TRAGS_SYNC_PROGRAM!;
  server = createServer((q, s) => {
    let t = ''; q.on('data', (c) => (t += c)); q.on('end', () => {
      const body = t ? JSON.parse(t) : undefined;
      const answer = (o: unknown, code = 200) => { s.writeHead(code, { 'content-type': 'application/json' }); s.end(JSON.stringify(o)); };
      if (q.url === '/api/sync/config') return answer(REGISTERS);
      if (q.url === '/api/sync-report/pending') return answer({ retry: false });
      calls.push({ path: q.url!, body });
      if (/bulk$/.test(q.url!)) return failWrites && !body.dry ? answer({ error: 'broken' }, 400) : answer({ inserted: 0, updated: body.rows.length, unchanged: 0, total: body.rows.length, ...(oldSite ? {} : { matchBy: body.matchBy }) });
      answer({ ok: true });
    });
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  site = `http://127.0.0.1:${(server.address() as any).port}`;
});
after(() => { server.close(); rmSync(dir, { recursive: true, force: true }); });

let folder: string;
async function start() { folder = mkdtempSync(join(dir, 'reg-')); writeFileSync(join(folder, 'sync.config.json'), JSON.stringify({ site, folder, files: { [FILE]: 'NFI' } })); failWrites = false; }
async function register(rows: [string, string, string][]) {
  const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('Data-2026');
  ws.addRow(['Subcontractor NFI No', 'NFI Status', 'Subcontractor NFI Received Date', 'Location of Inspection', 'ITP Activity Description']);
  for (const [no, status, date] of rows) ws.addRow([no, status, new Date(date), 'Site A', `Item ${no}`]);
  writeFileSync(join(folder, FILE), Buffer.from(await wb.xlsx.writeBuffer()));
}
async function run(...args: string[]) {
  calls = [];
  const p = spawn(process.execPath, [program, '--config', join(folder, 'sync.config.json'), ...args], { env: { ...process.env, TRAGS_SYNC_KEY: 'k'.repeat(40) } });
  let out = ''; p.stdout.on('data', (c) => (out += c)); p.stderr.on('data', (c) => (out += c));
  await new Promise((ok) => p.on('close', ok));
  const sent = (dry: boolean) => calls.filter((c) => /bulk$/.test(c.path) && !!c.body.dry === dry).flatMap((c) => c.body.rows.map((r: any) => r.nfi_no));
  return { out, checked: sent(true), written: sent(false), report: calls.find((c) => c.path === '/api/sync-report')?.body };
}
const three: [string, string, string][] = [['N-1', 'Open', '2026-10-05'], ['N-2', 'Open', '2026-11-20'], ['N-3', 'Open', '2026-09-01']];

test('the first run sends every row, the next only the changed one', async () => {
  await start(); await register(three);
  const a = await run(); assert.deepEqual(a.written, ['N-1', 'N-2', 'N-3'], a.out);
  await register([three[0], ['N-2', 'Closed', '2026-11-20'], three[2]]);
  const b = await run(); assert.deepEqual([b.checked, b.written], [['N-2'], ['N-2']], b.out);
});
test('rows whose upload failed are sent again on the next run', async () => {
  await start(); await register(three); failWrites = true;
  assert.match((await run()).out, /ERROR/);
  failWrites = false;
  assert.deepEqual((await run()).written, ['N-1', 'N-2', 'N-3']);
});
test('a dry run remembers nothing', async () => {
  await start(); await register(three);
  await run('--dry');
  assert.equal(existsSync(join(folder, 'sync-rows')), false);
  assert.equal((await run()).written.length, 3);
});
test('--force sends every row again', async () => {
  await start(); await register(three); await run();
  assert.equal((await run('--force', FILE)).written.length, 3);
});
test('a row removed from the file is reported and never deleted', async () => {
  await start(); await register(three); await run();
  await register(three.slice(0, 2));
  const r = await run();
  assert.match(r.out, /1 row.* no longer in the file.*N-3/); assert.deepEqual(r.written, []);
  assert.ok(calls.every((c) => /bulk$|sync-report$|done$/.test(c.path)));
});

test('each run reports file date, newest entry and row count of every register, also when nothing changed', async () => {
  await start(); await register(three);
  const first = (await run('--kept', FILE)).report.registers[0];
  assert.deepEqual({ file: first.file, code: first.code, newest: first.newest, rows: first.rows, copy: first.copy }, { file: FILE, code: 'NFI', newest: '2026-11-20', rows: 3, copy: 'kept' });
  assert.match(first.fileTime, /^\d{4}-\d\d-\d\dT/); assert.match(first.at, /^\d{4}-/);
  const second = await run();
  assert.deepEqual([second.checked, second.report.registers[0].newest, second.report.registers[0].rows, second.report.registers[0].copy], [[], '2026-11-20', 3, 'ok']);
});
test('a register file that is missing from the folder is reported', async () => {
  await start();
  const r = (await run()).report.registers[0];
  assert.deepEqual([r.file, r.fileTime, r.newest], [FILE, null, null]);
});

test('planned audits without a report number are sent, matched by UID; the count of rows left out is reported', async () => {
  await start(); const file = '01- Audit Plan Register.xlsx';
  writeFileSync(join(folder, 'sync.config.json'), JSON.stringify({ site, folder, files: { [file]: 'AUD' } }));
  const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('Data-2026');
  ws.addRow(['UID', 'Sub Category', 'Plan Date of Audit', 'Audit Report No.', 'Department/ Function/Process', 'Actual Date of Audit']);
  ws.addRow(['001-01-26', 'Audit', new Date('2026-11-05'), 'IAR-01-26', 'Store', new Date('2026-11-05')]);
  ws.addRow(['002-01-26', 'Audit', new Date('2026-12-30'), null, 'Store', null]);
  ws.addRow(['003-01-26', 'Audit', new Date('2026-12-30'), null, 'HR', null]); ws.addRow(['003-01-26', 'Audit', new Date('2026-12-31'), null, 'HR', null]);
  writeFileSync(join(folder, file), Buffer.from(await wb.xlsx.writeBuffer()));
  const r = await run();
  const bulk = calls.filter((c) => c.path === '/api/sync/AUD/bulk');
  assert.deepEqual(bulk.map((c) => c.body.matchBy), ['uid-first', 'uid-first']);
  assert.deepEqual(bulk[1].body.rows.map((x: any) => x.uid), ['001-01-26', '002-01-26'], r.out);
  assert.equal(r.report.registers[0].leftOut, 2);
});
test('a held or failed daily file is reported as held or failed, not as never uploaded or up to date', async () => {
  await start(); await register(three); failWrites = true;
  assert.equal((await run()).report.registers[0].result, 'failed');
  failWrites = false; await run(); assert.match((await run()).report.registers[0].result, /updated|no changes/);
  const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('Data-2026'); ws.addRow(['Something', 'Else', 'Entirely']); ws.addRow([1, 2, 3]); writeFileSync(join(folder, FILE), Buffer.from(await wb.xlsx.writeBuffer()));
  const held = (await run()).report.registers[0]; assert.deepEqual([held.result, held.newest], ['held', '2026-11-20']);
});

test('a cut-off list of sent rows does not stop the register: all rows are compared again', async () => {
  await start(); await register(three); await run();
  writeFileSync(join(folder, 'sync-rows', 'NFI.json'), '{"N-1":"ab');
  await register([three[0], ['N-2', 'Closed', '2026-11-20'], three[2]]);
  const r = await run(); assert.doesNotMatch(r.out, /ERROR/); assert.deepEqual(r.written, ['N-1', 'N-2', 'N-3']);
});
test('an older website that cannot match audits by UID gets no audits', async () => {
  await start(); const file = '01- Audit Plan Register.xlsx'; oldSite = true;
  writeFileSync(join(folder, 'sync.config.json'), JSON.stringify({ site, folder, files: { [file]: 'AUD' } }));
  const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('Data-2026');
  ws.addRow(['UID', 'Sub Category', 'Plan Date of Audit', 'Audit Report No.', 'Department/ Function/Process', 'Actual Date of Audit']);
  ws.addRow(['002-01-26', 'Audit', new Date('2026-12-30'), null, 'Store', null]);
  writeFileSync(join(folder, file), Buffer.from(await wb.xlsx.writeBuffer()));
  const r = await run(); oldSite = false;
  assert.match(r.out, /ERROR.*older version/); assert.equal(calls.filter((c) => /bulk$/.test(c.path) && !c.body.dry).length, 0);
});
