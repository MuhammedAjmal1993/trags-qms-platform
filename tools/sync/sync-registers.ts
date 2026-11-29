// Register auto-sync: reads the TRAGS Excel registers in a PC folder and sends changed files to the website.
// Built into one file with `npm run build:sync` and run by run-sync.ps1 (Windows Task Scheduler, every 30 min).
//
// Safety:
// - Only files whose content changed since the last successful sync are read.
// - Each changed file is first checked with a dry run (nothing written). If it would add more new rows than
//   the limit (max(25, 10% of the file)), it is HELD and reported instead of written, because that usually
//   means the rows did not match existing records (wrong register, changed key columns) and would create duplicates.
// - The website only adds new rows and updates changed ones. Nothing is deleted, cleared or closed.
//
// Usage: node sync-registers.mjs [--config sync.config.json] [--dry] [--force "02- Finding Register.xlsx"]
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, appendFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname, resolve } from 'node:path';
import type { RegisterConfig } from '../../shared/registers';
import { mapHeaders } from '../../shared/logic';
import { readWorkbook, analyseSheets, readRows } from '../../src/lib/excel';

type Conf = { site: string; folder: string; files: Record<string, string>; holdNewRowsOver?: number; holdNewRowsShare?: number };
type State = Record<string, { hash: string; at: string; register: string; result: string }>;

const args = process.argv.slice(2);
const opt = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const confPath = resolve(opt('--config') || join(process.cwd(), 'sync.config.json'));
const here = dirname(confPath);
const statePath = join(here, 'sync-state.json');
const logPath = join(here, 'sync.log');
const dryOnly = args.includes('--dry');
const force = new Set(args.filter((_, i) => args[i - 1] === '--force'));

const log = (m: string) => { const line = `${new Date().toISOString()}  ${m}`; console.log(line); appendFileSync(logPath, line + '\n'); };

async function main() {
  const conf: Conf = JSON.parse(readFileSync(confPath, 'utf8'));
  const key = process.env.TRAGS_SYNC_KEY;
  if (!key) throw new Error('No sync key. Run setup-sync.ps1 first (it stores the key encrypted for this Windows user).');
  const state: State = existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf8')) : {};
  const api = async (path: string, body?: unknown) => {
    const r = await fetch(conf.site.replace(/\/$/, '') + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'x-sync-key': key, 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const t = await r.text();
    if (!r.ok) throw new Error(`${r.status} ${t.slice(0, 200)}`);
    return JSON.parse(t);
  };

  const configs: RegisterConfig[] = await api('/api/sync/config');
  const byCode = new Map(configs.map((c) => [c.code, c]));
  const names = readdirSync(conf.folder).filter((f) => /\.xlsx$/i.test(f) && !f.startsWith('~$'));
  let changed = 0;
  for (const name of names) {
    const code = conf.files[name];
    if (!code) continue; // not listed in sync.config.json: never synced
    const cfg = byCode.get(code);
    if (!cfg) { log(`SKIP  ${name}: register ${code} not found on the website`); continue; }
    const path = join(conf.folder, name);
    let buf: Buffer;
    try { buf = readFileSync(path); } catch (e: any) { log(`RETRY ${name}: could not read (${e.code || e.message}); will try next run`); continue; }
    const hash = createHash('sha256').update(buf).digest('hex');
    if (state[name]?.hash === hash && !force.has(name)) continue;
    changed++;

    try {
    const wb = await readWorkbook(new File([new Uint8Array(buf)], name));
    const sheet = analyseSheets(wb, cfg)[0];
    if (!sheet || sheet.score < 3) { log(`HOLD  ${name}: headers do not match ${cfg.name} (only ${sheet?.score ?? 0} columns recognised)`); continue; }
    const rows = readRows(wb, sheet.name, sheet.headerRow, mapHeaders(cfg, sheet.headers)).rows;

    // 1) Dry run: count only.
    const tot = { inserted: 0, updated: 0, unchanged: 0, total: 0 };
    for (let i = 0; i < rows.length; i += 200) {
      const r = await api(`/api/sync/${code}/bulk`, { rows: rows.slice(i, i + 200), file: name, dry: true });
      for (const k of Object.keys(tot) as (keyof typeof tot)[]) tot[k] += r[k];
    }
    const limit = Math.max(conf.holdNewRowsOver ?? 25, Math.round(rows.length * (conf.holdNewRowsShare ?? 0.1)));
    const summary = `${rows.length} rows from sheet "${sheet.name}": ${tot.inserted} new, ${tot.updated} changed, ${tot.unchanged} unchanged`;
    if (dryOnly) { log(`DRY   ${name} → ${code}: ${summary}`); continue; }
    if (tot.inserted > limit && !force.has(name)) {
      log(`HOLD  ${name} → ${code}: ${summary}. More than ${limit} new rows: not written. Check the file, or import it in the Upload Center, or run once with --force "${name}".`);
      continue;
    }
    if (!tot.inserted && !tot.updated) {
      state[name] = { hash, at: new Date().toISOString(), register: code, result: 'no changes' };
      log(`OK    ${name} → ${code}: no row changes`);
      continue;
    }
    // 2) Write.
    const done = { inserted: 0, updated: 0, unchanged: 0, total: 0 };
    for (let i = 0; i < rows.length; i += 200) {
      const r = await api(`/api/sync/${code}/bulk`, { rows: rows.slice(i, i + 200), file: name });
      for (const k of Object.keys(done) as (keyof typeof done)[]) done[k] += r[k];
    }
    await api(`/api/sync/${code}/done`, { file: name, totals: done });
    state[name] = { hash, at: new Date().toISOString(), register: code, result: `${done.inserted} new, ${done.updated} updated` };
    log(`SYNC  ${name} → ${code}: ${done.inserted} new, ${done.updated} updated, ${done.unchanged} unchanged`);
    } catch (e: any) { log(`ERROR ${name}: ${e.message || e} (other files continue; retried next run)`); }
  }
  if (!dryOnly) writeFileSync(statePath, JSON.stringify(state, null, 2));
  if (!changed) log('No changed registers.');
}

main().catch((e) => { log(`ERROR ${e.message || e}`); process.exit(1); });
