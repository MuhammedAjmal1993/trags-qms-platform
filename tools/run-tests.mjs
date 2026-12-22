// Bundles and runs the *.test.ts files of the given folders. Usage: node tools/run-tests.mjs tools/sync tools/report
import { readdirSync, rmSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, basename } from 'node:path';
import { spawnSync } from 'node:child_process';
import { build } from 'esbuild';

const folders = process.argv.slice(2);
// Node's test runner ignores anything under node_modules, so the bundles go to the temp folder.
const out = mkdtempSync(join(tmpdir(), 'trags-tests-'));
const entries = folders.flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.test.ts')).map((f) => join(d, f)));
if (!entries.length) { console.error('No tests found.'); process.exit(1); }
const common = {
  bundle: true, platform: 'node', format: 'esm', target: 'node20', logLevel: 'warning',
  banner: { js: "import { createRequire as cr } from 'module'; const require = cr(import.meta.url);" },
};
await build({ ...common, entryPoints: entries, outdir: out, outExtension: { '.js': '.mjs' }, entryNames: '[name]' });
// The sync program itself, for the tests that run it.
const program = join(out, 'sync-program.mjs');
if (folders.includes('tools/sync')) await build({ ...common, entryPoints: ['tools/sync/sync-registers.ts'], outfile: program });
const files = entries.map((f) => join(out, basename(f).replace(/\.ts$/, '.mjs')).replaceAll('\\', '/'));
const r = spawnSync(process.execPath, ['--test', '--test-reporter=spec', ...files], { stdio: 'inherit', env: { ...process.env, TRAGS_SYNC_PROGRAM: program } });
rmSync(out, { recursive: true, force: true });
process.exit(r.status ?? 1);
