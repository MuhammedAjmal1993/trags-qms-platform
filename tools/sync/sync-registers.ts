// Register auto-sync: reads the TRAGS Excel registers in a PC folder and sends changed files to the website.
// Built into one file with `npm run build:sync` and run by run-sync.ps1 (Windows Task Scheduler, daily 1 PM).
//
// Monthly registers (sync.config.json "monthly") are large and use much of the database's daily read allowance,
// so they are left out of the daily run: they sync on the first run on or after the set day, once a month.
// A held file waits for next month; a failed one is retried on later runs, 3 attempts at most.
//
// Safety:
// - Only files whose content changed since the last successful sync are read.
// - Of a changed file, only the rows that differ from the last successful upload are sent (sync-rows folder).
//   --force sends every row again. A row removed from the file is reported and stays on the website.
// - Each changed file is first checked with a dry run (nothing written). If it would add more new rows than
//   the limit (max(25, 10% of the file)), it is HELD and reported instead of written, because that usually
//   means the rows did not match existing records (wrong register, changed key columns) and would create duplicates.
// - The website only adds new rows and updates changed ones. Nothing is deleted, cleared or closed.
// - Rows are read with the rules in read-rules.ts: blank cells are never sent, rows without a key or with a
//   repeated key are left out, and a register without rules is never uploaded (not even with --force).
// - A key reused from an older sheet is left out; for Welding the older rows are sent along instead, so that
//   each row matches its own record.
// - sync.config.json "noRecount" lists registers for which the website's recount step is not called.
//
// Usage: node sync-registers.mjs [--config sync.config.json] [--dry] [--force "02- Finding Register.xlsx"]
//        [--skip "08- RFI Register.xlsx"]   leave this file for a later run
//        [--list-due]                       only print the files that would sync today
import { readFileSync, writeFileSync, renameSync, existsSync, readdirSync, statSync, appendFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname, resolve } from 'node:path';
import type { RegisterConfig } from '../../shared/registers';
import { readWorkbook, analyseSheets } from '../../src/lib/excel';
import { syncKey, matchBy, hasReadingRules, mapSyncHeaders, prepareRows, readSheet, keysOf, readByPlace, placeOf, continuesIn, overlayFindings, earlierSheet, earlierRows, sendsOlderRows, chunkRows, type Keep } from './read-rules';
import { newestEntry } from './freshness';
import { pickChanged, type Known } from './changed-rows';

type Monthly = { day: number; startMonth?: string; files: string[]; holdNewRowsShare?: number };
type Conf = { site: string; folder: string; files: Record<string, string>; holdNewRowsOver?: number; holdNewRowsShare?: number; monthly?: Monthly; noRecount?: string[];
  findingOverlay?: { file: string; sheet: string }; keepWebsite?: Keep[] };
// newest, rows: newest entry date and number of rows of the file last uploaded.
// month: calendar month (YYYY-MM) a monthly register has been dealt with. failed: its failed attempts in a month.
type State = Record<string, { hash?: string; at: string; register: string; result: string; newest?: string | null; rows?: number; leftOut?: number; sheet?: string; month?: string; failed?: { month: string; n: number } }>;
const MONTHLY_ATTEMPTS = 3;

const args = process.argv.slice(2);
const opt = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const confPath = resolve(opt('--config') || join(process.cwd(), 'sync.config.json'));
const here = dirname(confPath);
const statePath = join(here, 'sync-state.json');
const logPath = join(here, 'sync.log');
const rowsPath = (code: string) => join(here, 'sync-rows', `${code}.json`);
// Written beside the old file and then renamed, so that a power cut never leaves half a file.
const save = (path: string, text: string) => { writeFileSync(`${path}.new`, text); renameSync(`${path}.new`, path); };
const knownRows = (path: string): Known => { try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return {}; } };
const dryOnly = args.includes('--dry');
const force = new Set(args.filter((_, i) => args[i - 1] === '--force'));
const skip = new Set(args.filter((_, i) => args[i - 1] === '--skip'));
const copyFailed = new Set(args.filter((_, i) => args[i - 1] === '--copy-failed'));
const kept = new Set(args.filter((_, i) => args[i - 1] === '--kept')); // newer on this PC than on the server

// Outcome of this run, sent to the website for Admin → Sync Status.
type Outcome = 'synced' | 'ok' | 'held' | 'paused' | 'error' | 'warning';
const startedAt = new Date().toISOString();
const results: { file: string; code: string; status: Outcome; message: string }[] = [];
const note = (file: string, code: string, status: Outcome, message: string) => results.push({ file, code, status, message });
let send: ((fatal?: string) => Promise<void>) | undefined;

const log = (m: string) => { const line = `${new Date().toISOString()}  ${m}`; console.log(line); appendFileSync(logPath, line + '\n'); };

/** The texts of a heading row, by position. */
function rowTexts(wb: any, sheet: string, r: number): string[] {
  const out: string[] = [];
  wb.getWorksheet(sheet).getRow(r).eachCell({ includeEmpty: true }, (c: any, i: number) => { const v = c.value; out[i - 1] = String(v?.richText ? v.richText.map((t: any) => t.text).join('') : v?.result ?? v ?? ''); });
  return out;
}

async function main() {
  const conf: Conf = JSON.parse(readFileSync(confPath, 'utf8'));
  const state: State = existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf8')) : {};

  // The PC's local calendar decides the day and month.
  const now = new Date();
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const isMonthly = (name: string) => !!conf.monthly?.files.includes(name);
  const monthlyDue = (name: string) => isMonthly(name) && now.getDate() >= conf.monthly!.day
    && month >= (conf.monthly!.startMonth ?? '') && state[name]?.month !== month;
  const due = (name: string) => force.has(name) || (!skip.has(name) && (!isMonthly(name) || monthlyDue(name)));

  const key = process.env.TRAGS_SYNC_KEY;
  // An administrator pressed Fix / Re-sync: files that were held or failed are checked again.
  // The safety hold still applies. A website that cannot answer changes nothing.
  const applyRetry = async () => {
    if (!key || dryOnly) return;
    try {
      const r = await fetch(conf.site.replace(/\/$/, '') + '/api/sync-report/pending', { headers: { 'x-sync-key': key } });
      if (!r.ok || !((await r.json()) as { retry?: boolean }).retry) return;
      for (const s of Object.values(state)) if (s.result === 'held' || s.result === 'failed') { delete s.month; delete s.failed; delete s.hash; }
    } catch { /* offline: normal run */ }
  };
  await applyRetry();

  if (args.includes('--list-due')) {
    for (const name of Object.keys(conf.files)) if (due(name)) console.log(name);
    return;
  }

  if (!key) throw new Error('No sync key. Run setup-sync.ps1 first (it stores the key encrypted for this Windows user).');
  // A dropped connection or a busy website is tried again twice before the file counts as failed.
  const api = async (path: string, body?: unknown): Promise<any> => {
    for (let n = 1; ; n++) {
      try { return await call(path, body); } catch (e: any) {
        const m = String(e.message || e);
        if (n >= 3 || !/fetch failed|ECONN|ETIMEDOUT|^(429|50[0234])\b/.test(m) || /daily|free tier/i.test(m)) throw e;
        await new Promise((ok) => setTimeout(ok, n * 4000));
      }
    }
  };
  const call = async (path: string, body?: unknown) => {
    const r = await fetch(conf.site.replace(/\/$/, '') + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'x-sync-key': key, 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const t = await r.text();
    if (!r.ok) throw new Error(`${r.status} ${t.slice(0, 200)}`);
    return JSON.parse(t);
  };

  if (!dryOnly) send = async (fatal?: string) => {
    // One line per register for the sync page, whether or not it was read today.
    const registers = Object.entries(conf.files).map(([file, code]) => {
      const s = state[file], path = join(conf.folder, file);
      // What happened in this run comes first: a held daily file keeps its earlier saved state.
      const now = results.filter((x) => x.file === file).at(-1)?.status;
      return { file, code, at: s?.at ?? null, result: now === 'held' ? 'held' : now === 'error' ? 'failed' : s?.result ?? 'never', newest: s?.newest ?? null, rows: s?.rows ?? null, leftOut: s?.leftOut ?? null, monthly: isMonthly(file),
        fileTime: existsSync(path) ? statSync(path).mtime.toISOString() : null, copy: copyFailed.has(file) ? 'failed' : kept.has(file) ? 'kept' : 'ok' };
    });
    try { await api('/api/sync-report', { startedAt, results, registers, fatal }); } catch (e: any) { log(`NOTE  run report not sent to the website: ${e.message || e}`); }
  };
  const configs: RegisterConfig[] = await api('/api/sync/config');
  const byCode = new Map(configs.map((c) => [c.code, syncKey(c)]));
  // Monthly registers go last, so the daily ones are in before the large files use the read allowance.
  const names = readdirSync(conf.folder).filter((f) => /\.xlsx$/i.test(f) && !f.startsWith('~$'))
    .sort((a, b) => Number(isMonthly(a)) - Number(isMonthly(b)));
  let changed = 0;
  for (const name of names) {
    const code = conf.files[name];
    if (!code) continue; // not listed in sync.config.json: never synced
    if (copyFailed.has(name)) note(name, code, skip.has(name) ? 'error' : 'warning', 'The file could not be copied from the server share.');
    if (!due(name)) {
      // A monthly file that was held or failed stays visible until it is dealt with.
      const s = state[name];
      if (!skip.has(name) && (s?.result === 'held' || s?.result === 'failed')) note(name, code, s.result === 'held' ? 'held' : 'error', `Monthly register ${s.result} on ${s.at.slice(0, 10)}.`);
      continue;
    }
    // Decided before anything is saved: a forced run before the set day does not use up the month.
    const monthDone = monthlyDue(name) ? { month } : {};
    const cfg = byCode.get(code);
    if (!cfg) { log(`SKIP  ${name}: register ${code} not found on the website`); continue; }
    if (!hasReadingRules(code)) {
      // Uploading it without reading rules would damage website records, so --force does not override this.
      log(`PAUSED  ${name} → ${code}: not uploaded. The reading rules for this register are not ready yet.`);
      note(name, code, 'paused', 'No reading rules for this register.');
      if (monthDone.month && !dryOnly) state[name] = { ...state[name], at: new Date().toISOString(), register: code, result: 'paused', ...monthDone };
      continue;
    }
    const path = join(conf.folder, name);
    let buf: Buffer;
    try { buf = readFileSync(path); } catch (e: any) { log(`RETRY ${name}: could not read (${e.code || e.message}); will try next run`); note(name, code, 'error', `Could not read the file (${e.code || e.message}).`); continue; }
    const hash = createHash('sha256').update(buf).digest('hex');
    // A file from before the newest entry was recorded is read once more.
    if (state[name]?.hash === hash && state[name].newest !== undefined && !force.has(name)) { Object.assign(state[name], monthDone); note(name, code, 'ok', 'Not changed since the last sync.'); continue; }
    changed++;

    try {
    const wb = await readWorkbook(new File([new Uint8Array(buf)], name));
    const infos = analyseSheets(wb, cfg);
    // The sheet that fits the register best; of sheets that fit equally well, the one of the latest year ("Data-2027").
    const yearIn = (s?: string) => Number(s?.match(/20\d{2}/)?.[0] ?? 0);
    const place = readByPlace(code) ? placeOf(code) : undefined;
    const sheet = place ? infos.filter((s) => s.name === place.sheet).map((s) => ({ ...s, headerRow: place.hr, score: 99, headers: rowTexts(wb, s.name, place.hr) }))[0]
      : infos.filter((s) => s.score >= (infos[0]?.score ?? 0) - 1 && yearIn(s.name) >= yearIn(infos[0]?.name)).sort((a, b) => yearIn(b.name) - yearIn(a.name) || b.score - a.score)[0];
    if (!sheet || sheet.score < 3) { log(`HOLD  ${name}: headers do not match ${cfg.name} (only ${sheet?.score ?? 0} columns recognised)`); note(name, code, 'held', `Headers do not match ${cfg.name}.`); continue; }
    const read = readSheet(wb, sheet.name, sheet.headerRow, mapSyncHeaders(cfg, sheet.headers), continuesIn(code));
    if (code === 'FND' && conf.findingOverlay) {
      const o = conf.findingOverlay;
      const owb = await readWorkbook(new File([new Uint8Array(readFileSync(join(conf.folder, o.file)))], o.file));
      const info = analyseSheets(owb, cfg).find((s) => s.name === o.sheet);
      if (!info) throw new Error(`sheet "${o.sheet}" not found in ${o.file}`);
      overlayFindings(read, readSheet(owb, o.sheet, info.headerRow, mapSyncHeaders(cfg, info.headers)));
    }
    const olderKeys = new Set<string>();
    const olderRows: Record<string, unknown>[] = [];
    for (const other of place ? [] : infos) {
      if (other.score < 3 || !earlierSheet(code, other.name, sheet.name)) continue;
      const old = readSheet(wb, other.name, other.headerRow, mapSyncHeaders(cfg, other.headers));
      if (sendsOlderRows(code)) for (const r of earlierRows(code, cfg, old)) olderRows.push(r);
      else for (const k of keysOf(code, cfg, old)) olderKeys.add(k);
    }
    const { rows, skipped, repeatedKeys } = prepareRows(code, cfg, read, { olderKeys, olderRows, keep: conf.keepWebsite });
    if (skipped.noKey || skipped.olderKey || skipped.repeatedKey) {
      log(`NOTE  ${name} → ${code}: left out ${skipped.noKey} rows without ${cfg.keyFields.join(' + ')}, ${skipped.olderKey} rows whose key is already used on an earlier sheet, and ${skipped.repeatedKey} rows with a repeated key${repeatedKeys.length ? ` (${repeatedKeys.slice(0, 5).join('; ')})` : ''}.`);
    }
    if (read.length && !rows.length) { log(`HOLD  ${name} → ${code}: none of the ${read.length} rows could be used. Check the column headers.`); note(name, code, 'held', 'None of the rows could be used. Check the column headers.'); continue; }

    const info = { sheet: sheet.name, newest: newestEntry(code, rows, new Date().toISOString().slice(0, 10)), rows: rows.length, leftOut: skipped.noKey + skipped.olderKey + skipped.repeatedKey };
    const known: Known = force.has(name) ? {} : knownRows(rowsPath(code));
    const picked = pickChanged(cfg, rows, known);
    const repeated = new Set(repeatedKeys);
    const gone = picked.gone.filter((k) => !repeated.has(k)); // a repeated key is still in the file
    const goneText = gone.length ? `${gone.length} row${gone.length > 1 ? 's are' : ' is'} no longer in the file (kept on the website): ${gone.slice(0, 5).join('; ')}${gone.length > 5 ? ' ...' : ''}.` : '';
    if (goneText) log(`NOTE  ${name} → ${code}: ${goneText}`);
    // Remembered only after the rows are on the website, so a failed upload sends them again.
    const remember = () => { mkdirSync(join(here, 'sync-rows'), { recursive: true }); save(rowsPath(code), JSON.stringify(picked.next)); };
    const batches = chunkRows(cfg, picked.send, 200);

    // 1) Dry run: count only.
    const same = rows.length - picked.send.length;
    const tot = { inserted: 0, updated: 0, unchanged: same, total: same };
    for (const batch of batches) {
      const r = await api(`/api/sync/${code}/bulk`, { rows: batch, file: name, matchBy: matchBy(code), dry: true });
      // An older website matches by report number only and would add planned audits a second time.
      if (matchBy(code) === 'uid-first' && r.matchBy !== 'uid-first') throw new Error('The website is an older version that cannot match these rows. Nothing was written.');
      for (const k of Object.keys(tot) as (keyof typeof tot)[]) tot[k] += r[k];
    }
    // A month of RFIs is far more than a day's, so monthly registers may have a wider limit.
    const share = (isMonthly(name) ? conf.monthly!.holdNewRowsShare : undefined) ?? conf.holdNewRowsShare ?? 0.1;
    // First run on the sheet of a new year: its rows are all new, and that is expected.
    const newYear = yearIn(state[name]?.sheet) > 0 && yearIn(sheet.name) > yearIn(state[name]?.sheet);
    const limit = newYear ? rows.length : Math.max(conf.holdNewRowsOver ?? 25, Math.round(rows.length * share));
    const summary = `${rows.length} rows from sheet "${sheet.name}": ${tot.inserted} new, ${tot.updated} changed, ${tot.unchanged} unchanged`;
    if (dryOnly) { log(`DRY   ${name} → ${code}: ${summary}`); continue; }
    if (tot.inserted > limit && !force.has(name)) {
      log(`HOLD  ${name} → ${code}: ${summary}. More than ${limit} new rows: not written. Check the file, or import it in the Upload Center, or run once with --force "${name}".${isMonthly(name) ? ' Not checked again until next month.' : ''}`);
      note(name, code, 'held', `${summary}. More than ${limit} new rows: not written. Check the file.`);
      // A held monthly file is not re-read every day; its saved hash stays as it was.
      if (monthDone.month) state[name] = { ...state[name], at: new Date().toISOString(), register: code, result: 'held', ...monthDone };
      continue;
    }
    if (!tot.inserted && !tot.updated) {
      remember();
      state[name] = { hash, at: new Date().toISOString(), register: code, result: 'no changes', ...info, ...monthDone };
      log(`OK    ${name} → ${code}: no row changes`);
      note(name, code, 'ok', `No row changes. ${goneText}`.trim());
      continue;
    }
    // 2) Write.
    const done = { inserted: 0, updated: 0, unchanged: same, total: same };
    for (const batch of batches) {
      const r = await api(`/api/sync/${code}/bulk`, { rows: batch, file: name, matchBy: matchBy(code) });
      for (const k of Object.keys(done) as (keyof typeof done)[]) done[k] += r[k];
    }
    remember();
    if (!conf.noRecount?.includes(code)) await api(`/api/sync/${code}/done`, { file: name, totals: done });
    state[name] = { hash, at: new Date().toISOString(), register: code, result: `${done.inserted} new, ${done.updated} updated`, ...info, ...monthDone };
    log(`SYNC  ${name} → ${code}: ${done.inserted} new, ${done.updated} updated, ${done.unchanged} unchanged`);
    note(name, code, 'synced', `${done.inserted} new, ${done.updated} updated. ${goneText}`.trim());
    } catch (e: any) {
      let next = 'retried next run';
      if (monthDone.month && !dryOnly) {
        const n = (state[name]?.failed?.month === month ? state[name].failed!.n : 0) + 1;
        const giveUp = n >= MONTHLY_ATTEMPTS;
        state[name] = { ...state[name], at: new Date().toISOString(), register: code, result: 'failed', failed: { month, n }, ...(giveUp ? monthDone : {}) };
        next = giveUp ? `${n} attempts failed; not tried again until next month` : `attempt ${n} of ${MONTHLY_ATTEMPTS}; retried next run`;
      }
      log(`ERROR ${name}: ${e.message || e} (other files continue; ${next})`);
      note(name, code, 'error', `${e.message || e} (${next})`);
    }
  }
  if (!dryOnly) save(statePath, JSON.stringify(state, null, 2));
  if (!changed) log('No changed registers.');
  await send?.();
}

main().catch(async (e) => { log(`ERROR ${e.message || e}`); await send?.(String(e.message || e)); process.exit(1); });
