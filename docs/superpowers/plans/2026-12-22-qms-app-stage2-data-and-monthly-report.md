# Stage 2: Data Sync Repair and Monthly QA/QC Report Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The register sync stays inside the free database limit and shows how fresh each register is, and the app produces the Monthly QA/QC Report in the November 2026 PowerPoint format.

**Architecture:** The PC sync keeps a hash per row and sends only changed rows. A pure function in `shared/monthly.ts` turns register rows into the report figures. The Worker loads the rows, saves drafts and frozen issues. The browser fills a PowerPoint master whose shapes carry field names, so the design can be changed in PowerPoint without code.

**Tech Stack:** TypeScript 7, Hono 4, Cloudflare D1/R2, React 19, fflate (already installed), node:test through esbuild (pattern of `npm run test:sync`), PowerShell 5.1.

**Spec:** `docs/superpowers/specs/2026-12-22-qms-app-design.md`, sections 17, 18, 19 (Reports row) and 20.

## Global Constraints

- Nothing is pushed, deployed, or copied over the live files in `11 Register Sync` before the user approves. Commit only to `redesign-v2`. Push to `main` deploys the live site.
- Never run the sync without `noRecount`, `findingOverlay`, `keepWebsite` and `monthly` in `sync.config.json`. Test runs use `-Dry` or a local copy.
- Never write to `\\172.16.3.208` or change the user's Excel registers.
- No client names, finding text or people's names in test files, commits or logs. Tests use invented data.
- The free plan allows 5,000,000 rows read and 100,000 rows written a day, 10 ms CPU a request.
- Blank Excel cells are never sent (present rule). Figures are never guessed: a missing value shows as "No data for (month)".
- An issued report is never changed. A correction is a new issue number.
- The app never signs or approves. Issuing is done by the signed-in user only.
- Blue-led design, Doha dates `dd-MMM-yyyy`, plain English.

- A new or changed response shape raises `CODE_VERSION` in `worker/cache.ts`.
- Database changes are new entries in `MIGRATIONS`; existing entries are not edited.

## Review Focus

1. A register with no rows in the month (RFI since August): the slide shows the latest month with data and its label, never 0% or a division by zero. (Task 4)
2. A register changed after the issue date: the issued report keeps its figures and lists the difference. (Task 6)
3. Longer lists than the November slide (8 trainings, 9 award winners, long site names): rows are limited to what fits, the last row reads "Other (n)", and text never leaves its card. (Task 7)
4. The PC copy of a register is newer than the server copy: it is kept, uploaded and reported. (Task 2)
5. A row deleted or its key changed in Excel: the sync reports it and never deletes it on the website. (Task 1)

## File Structure

| File | Responsibility |
|---|---|
| `tools/sync/changed-rows.ts` (new) | Row hashes, choice of rows to send |
| `tools/sync/sync-registers.ts` | Uses it; sends `newest` date per register |
| `tools/sync/run-sync.ps1` (new in repo; copy of the live script) | Copy rule "keep the newer file" |
| `tools/sync/read-rules.ts` | Reading rule for the Trade Award Register |
| `shared/monthly.ts` (new) | Figure types and all report rules |
| `worker/monthly.ts` (new) | Loads rows, drafts, plan baseline, issue |
| `worker/routes/monthly.ts` (new) | `/api/monthly/*` |
| `src/lib/pptxfill.ts` (new) | Fills a named PowerPoint master |
| `src/pages/MonthlyReport.tsx` (new) | Month, checks, preview, text, issue, download |
| `src/pages/SyncStatus.tsx` (new) | One line per register; replaces the present sync part of Admin and keeps its retry request |
| `tools/report/name-shapes.py` (new) | Makes the master from the November file |
| `tools/report/*.test.ts` (new) | Tests; script `test:report` |

---

### Task 1: Send only changed rows

**Files:** Create `tools/sync/changed-rows.ts`; modify `tools/sync/sync-registers.ts` (upload part, lines 185-218); test `tools/sync/changed-rows.test.ts`; extend `test:sync` in `package.json`.

**Interfaces:**
- Produces: `rowHash(row: Record<string, unknown>): string`; `pickChanged(cfg: RegisterConfig, rows: Row[], known: Record<string,string>): { send: Row[]; next: Record<string,string>; gone: string[] }`. Keys come from the existing `rowKey(cfg, row)`.
- State file: `sync-rows/<CODE>.json` beside `sync-state.json`.

- [ ] **Step 1: Failing tests** with these assertions:

```ts
const known = pickChanged(cfg('NFI'), [{nfi_no:'N-1',status:'Open'},{nfi_no:'N-2',status:'Open'}], {}).next;
const r = pickChanged(cfg('NFI'), [{nfi_no:'N-1',status:'Closed'},{nfi_no:'N-2',status:'Open'}], known);
assert.deepEqual(r.send, [{nfi_no:'N-1',status:'Closed'}]);
assert.deepEqual(pickChanged(cfg('NFI'), [{nfi_no:'N-2',status:'Open'}], known).gone.length, 1); // reported only
assert.equal(rowHash({a:1,b:2}), rowHash({b:2,a:1}));
```

- [ ] **Step 2:** `npm run test:sync`: fails, `pickChanged` missing.
- [ ] **Step 3:** Implement. Hashes are saved only after the upload of that register succeeds, so a failed run sends the rows again. The `holdNewRowsOver` / `holdNewRowsShare` checks keep using the count of the whole file. `--force <file>` sends all rows; the first run after this change also sends all rows.
- [ ] **Step 4:** `npm run test:sync`: all pass.
- [ ] **Step 5: Measure.** Local Worker (`npx wrangler dev --port 8788 -c <copy without ai>`), sum `meta.rows_read` for the `/api/sync/FND/bulk` call with one changed row and with all rows. Write both numbers at the end of this plan. Pass: one changed row reads under 1,000 rows.
- [ ] **Step 6:** Commit.

### Task 2: Keep the newer file, and show freshness

**Files:** Create `tools/sync/run-sync.ps1` from the live script; modify `worker/routes/syncreport.ts`, `tools/sync/sync-registers.ts`; test `tools/sync/copy-rule.test.ps1`.

**Interfaces:**
- Produces: PowerShell `Get-CopyAction([datetime]$server, [datetime]$local) -> 'copy' | 'keep' | 'same'`; the sync report result gains `newest: string | null` (latest real entry date in the register, not after today), `fileTime: string`, `copy: 'copy'|'keep'|'same'|'failed'`.

- [ ] **Step 1:** Failing test: server 21-Oct and local 1-Dec gives `keep`; server newer gives `copy`; equal within 2 seconds gives `same`; missing local file gives `copy`.
- [ ] **Step 2:** Implement. On `keep`, log `KEPT  newer on this PC: <file>` and upload the PC file.
- [ ] **Step 3:** `newest` uses the date column of each register: AUD `actual_date`, FND `issue_date`, TRN `actual_date`, CFB `id_date`, WRR `input_date`, RFI `rfi_date`, NFI `nfi_received`, LLR `date`, AWD `date`. Test with a future date and a blank.
- [ ] **Step 4:** `powershell -File tools/sync/copy-rule.test.ps1` and `npm run test:sync` pass. Commit.

### Task 3: Add the Trade Award Register

**Files:** Modify `tools/sync/read-rules.ts`, `tools/sync/read-rules.test.ts` (the AWD register and its columns already exist in `shared/registers.ts`); config line for `30-Trade Award Master Register.xlsx`: `AWD`.

**Interfaces:**
- Sheet `Nomination Log`, heading row 3. Column map: Month -> `period` as `YYYY-MM` and `date` as its first day; Welder Name -> `winner`; Welder ID -> `welder_id`; EMP No -> `emp_no`; Work Order -> `won`; Project/Site -> `site`; Welder Category -> `craft`; Nominator -> `nominator`; the three marks -> `productivity`, `quality`, `safety`; Total(Auto) -> `total`; Status -> `status` (`Nominated` | `Selected`); `award` is always `Welder of the Month`.
- `keyFields` stays `award, period, winner`.

- [ ] **Step 1:** Failing tests: a row with month 2026-09-01 and status `Selected` gives `period: '2026-09'`, `status: 'Selected'`; a row with no status gives no `status`; two rows with the same welder and month are reported as a repeated key.
- [ ] **Step 2:** Compare the `period` and `winner` spelling of the AWD records already on the website with the rows read, so that a first run updates them and adds no doubles. Match the existing `period` spelling if it differs. Then implement. Check that `/api/stats/section` awards figures (`worker/routes/sections.ts:97`) are the same before and after for the months already loaded.
- [ ] **Step 3:** `npm run test:sync`, `npm run build` pass. Dry run against the PC file: 166 rows read. Commit.

### Task 4: Report figures

**Files:** Create `shared/monthly.ts`; test `tools/report/monthly.test.ts` with invented rows; script `test:report`.

**Interfaces:**
- Consumes: plain register rows (`data` of each record).
- Produces:

```ts
export interface MonthlyInput { month: string; cutoff: string; baseline: PlanItem[] | null;
  rows: Record<'AUD'|'FND'|'TRN'|'CFB'|'WRR'|'RFI'|'NFI'|'LLR'|'AWD', Record<string, any>[]> }
export interface PlanItem { register: 'AUD'|'TRN'; key: string; kind: string; plan_date: string }
export type Fig = { value: number | null; of?: number | null; ids: string[]; period?: string };
export function monthlyFigures(i: MonthlyInput): { figures: Record<string, Fig>; lists: Record<string, Row[]>; notes: string[] }
```

- Figure names are the fields used in the PowerPoint master: `audits.planned`, `audits.conducted`, `audits.surveillance.planned`, `findings.total`, `findings.ncr`, `findings.obs`, `findings.afi`, `findings.audit`, `findings.closed`, `findings.trend.1` to `.6`, `training.held`, `training.people`, `nfi.raised`, `rfi.ytd`, `rfi.approved_pct`, `weld.joints`, `weld.rt`, `weld.joint_rate`, `weld.linear_rate`, `feedback.ytd`, `awards.nominated`, `awards.selected`, `lessons.count` and the rest of the November slides. The full list is exported as `FIELDS` with label, format and slide number.

- [ ] **Step 1: Failing tests**, rules from spec 17.3:

```ts
// joint rate: (RT - accepted) / RT
assert.equal(f['weld.joint_rate'].value, 8 / 842);           // rt 842, acc 834
// approved includes approved with comments
assert.equal(f['rfi.approved_pct'].value, (4441 + 245) / 5155);
// closure counts only up to the cut-off
assert.equal(f['findings.closed'].value, 1);                 // closed 5th; cut-off 6th; other closed 8th
// baseline keeps an audit that was moved to next month
assert.equal(f['audits.planned'].value, 2);
// month without welding rows uses the latest month that has rows
assert.equal(f['weld.joints'].period, '2026-10'); assert.ok(notes.includes('Welding: data period October 2026'));
// nothing at all gives null, not 0 and not NaN
assert.equal(empty.figures['weld.joint_rate'].value, null);
// source name spelling
assert.equal(f['findings.audit'].value, 1);                  // 'Audit', 'AUDIT ' both count
```

- [ ] **Step 2:** Run, fails. **Step 3:** Implement. Cancelled audits and trainings are not planned items. Dates are compared as `YYYY-MM-DD` text. Rows without a site are counted in the total and shown as "Site not given".
- [ ] **Step 4: Check with the real registers** (local script in the scratch folder, not committed): November 2026 with cut-off 22-Dec-2026 gives findings 29 (3 NCR, 21 OBS, 5 AFI), audit findings 11, closed 11, trend 25, 46, 10, 45, 61, 24, October welding 2,269 joints, 842 RT, 8 rejected, 14 films.
- [ ] **Step 5:** Commit.

### Task 5: Store plan, draft and issue

**Files:** Create `worker/monthly.ts`, `worker/routes/monthly.ts`; modify `worker/schema.ts` (next free migration id), `worker/index.ts`; test `tools/report/monthly-api.test.ts` against local `wrangler dev`.

**Interfaces:**
- Tables: `report_baseline(month, items, created_at)`; `report_text(month, field, value, updated_by, updated_at)`; `report_issue(id, month, issue_no, cutoff, figures, lists, texts, template_rev, r2_key, issued_by, issued_at)`, unique `(month, issue_no)`.
- Routes, all with the `reports` permission: `GET /api/monthly/:month?cutoff=`, `PUT /api/monthly/:month/text`, `POST /api/monthly/:month/issue`, `GET /api/monthly/:month/issues`, `GET /api/monthly/issue/:id`.

- [ ] **Step 1:** Failing tests: issue twice gives issue numbers 1 and 2; a register edit after issue 1 leaves `GET issue/1` unchanged; a user without `reports` gets 403; month `2026-13` gives 400.
- [ ] **Step 2:** Implement. The scheduled job writes the baseline on the first run of each month, once. Rows are read by register and date range with the existing indexes, and the result is cached with the present `cached()` helper.
- [ ] **Step 3:** Measure `rows_read` of one draft: pass under 60,000. Record it below. Commit.

### Task 6: Report page

**Files:** Create `src/pages/MonthlyReport.tsx`; modify `src/pages/Reports.tsx` (first tab), `src/App.tsx`, menu; styles in the existing report CSS.

**Interfaces:** Consumes Task 4 `FIELDS` and Task 5 routes.

- [ ] **Step 1:** Build in this order on the page: month and cut-off; check list (each source register: last entry date, last sync, state in words); 10 slide previews in HTML with the same cards; editable text lines, each with the proposed text and the record it comes from; Issue button with a confirmation showing month, cut-off and open warnings; list of issues with "Changes since this issue".
- [ ] **Step 2:** Tapping a figure opens the register page filtered to `Fig.ids`.
- [ ] **Step 3:** Browser test at 360, 390, 768 and 1280 px: no sideways scrolling, all controls at least 44 px on phones, keyboard reachable, figures on the page equal the API figures, issued month shows its saved figures after a register edit. Commit.

### Task 7: PowerPoint and PDF in the November format

**Files:** Create `tools/report/name-shapes.py`, `src/lib/pptxfill.ts`; master saved as a template through `POST /api/templates/MONTHLY`; test `tools/report/pptxfill.test.ts`.

**Interfaces:**
- Produces: `fillPptx(master: Uint8Array, d: { text: Record<string,string>; bars: Record<string, number|null>; images: Record<string, Uint8Array>; hide: string[] }): { file: Uint8Array; unknown: string[]; missing: string[] }`; `readNames(master): string[]`.
- Shape names in the master: `t:<field>` text; `b:<field>:<axis>:<group>` bar, axis `x` or `y`, scaled to the largest value in its group, with the original size of the longest bar as 100%; `i:<field>` picture (donuts, drawn as PNG by the app); `r:<list>:<n>:<column>` list cell. Names are set in PowerPoint's Selection Pane.

- [ ] **Step 1:** `name-shapes.py` renames the shapes of the November file by slide and present name, and stops if a shape is not found. Output: the master with sample words in place of names and figures.
- [ ] **Step 2: Failing tests:** text replaced with its font and colour kept; `&`, `<`, quotes and Arabic text survive; a bar with value 0 is hidden and with `null` shows "No data"; bars start from the same base line; a 9-row list in a 6-row table shows 5 rows and "Other (4)"; an unknown name is returned in `unknown`; the output opens again with `readNames`.
- [ ] **Step 3:** Implement with fflate and text-level editing of `<p:sp>` / `<p:pic>` blocks (the master has no grouped shapes; refuse a master that has them, with a clear message).
- [ ] **Step 4: Compare.** Fill the master with the exact November values and export both files to pictures with PowerPoint. Pass: all 10 slides look the same side by side; every text of the November file is present; the file opens without a repair message.
- [ ] **Step 5:** PDF: print view of the 10 previews, one slide per page, 13.33 x 7.5 in. Check text is not cut. Commit.

### Task 8: Sync page

**Files:** Create `src/pages/SyncStatus.tsx`; modify `worker/routes/syncreport.ts` (extend the present `sync_report`), `src/pages/Admin.tsx` and the Home warning.

- [ ] **Step 1:** One line per register: master, last file time, last upload, last entry date, rows, state. States: `Up to date`, `No new entries since <date>` (daily registers after 30 days, monthly ones after 45), `Newer copy on the PC`, `Failed: <reason>`, `Not in the sync`.
- [ ] **Step 2:** Daily database use: rows read today from the Worker's own counter in `settings`, warning at 3,000,000. The counter adds up `meta.rows_read` in the request wrapper and is written at most once a minute.
- [ ] **Step 3:** Test each state with invented sync reports; browser check at the four widths. Commit.

### Task 9: Full check and handover for approval

- [ ] `npm run build`, `npm run test:sync`, `npm run test:report` pass; the output is kept.
- [ ] Existing pages opened once in the local copy (Home, Findings, Audits, Dashboards, Reports, Documents, Ask): no errors.
- [ ] Produce the November report from the registers and give the user a list: figure, their report, app, reason.
- [ ] Review the whole branch with a fresh reviewer, correct, test again.
- [ ] Give the user the PowerPoint, the PDF and the page on a test copy. **Stop here for approval.**
- [ ] After approval only: back up the live sync folder, run `run-sync.ps1 -Dry` with the new script, compare, then publish, then check the live site and the next 13:00 run.

## Measurements

| Item | Before | After |
|---|---|---|
| Rows read, one changed finding (4,600 rows stored) | 9,201 | 3 |
| Rows read, check of the full Finding Register | 220,800 | 13,822 |
| Rows read, one monthly draft | 45,105 (real register rows, 22-Dec-2026) |
