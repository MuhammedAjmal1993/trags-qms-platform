# Stage 3: Base of the Quality Platform Implementation Plan

> Checked on 22-Dec-2026 by three independent readers and one verifier. 42 points, 2 refuted, the others corrected below.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The website becomes an installable app with a task list, a quality calendar, QMS / Project tracks, real links between records, a PDCA view, short entry forms and fingerprint sign-in, on which stages 4 to 10 can build.

**Architecture:** Track, PDCA step and calendar rules are pure functions in `shared/`, used by the Worker and the browser alike; nothing derived is stored. Links that the user makes are stored in one new table; links that follow from an exact number are worked out when a record is opened. The menu keeps all present addresses and only groups the hubs in a new way.

**Tech Stack:** TypeScript 7, Hono 4, Cloudflare D1, React 19, node:test through `tools/run-tests.mjs`, `@simplewebauthn/server` and `@simplewebauthn/browser` (new, task 9 only).

**Spec:** `docs/superpowers/specs/2026-12-22-quality-platform-redesign.md` (sections 4, 5, 6, 7, 12) and `docs/superpowers/specs/2026-12-22-qms-app-design.md` (sections 4, 5, 9, 11).

## Global Constraints

- Gate: the user approves the clickable preview (task 0) before task 1 starts. Nothing is pushed to `main` before the user approves the finished stage.
- Commit only to `redesign-v2`. Database changes are new entries in `MIGRATIONS`, from id 10; existing entries are not edited.
- Free plan: 5,000,000 rows read and 100,000 rows written a day, 10 ms CPU a request, about 50 database calls a request (a batch counts as one). No stored value is added to all records.
- In this stage Excel stays the master of the synced registers. The sync must not remove or change links. No closing rule is enforced yet; that is stage 4.
- The app never approves, signs, dates or closes by itself.
- Track values are `QMS` and `PROJECT`; a record with neither shows "Track not set". Nothing is guessed.
- AUD, TRN, FND, CFB and LLR records dated before the current year count as finished in the figures of the home page, as today. MRA, ITT, RSK, OPP, CRT, PCR, ASM, WLD and documents are judged by status and due date only; `PAST` is therefore removed from the MRA query of the home page. An open record of an earlier year is never shown as done (task 0, question 1).
- `today` is the day in Qatar (UTC+3), from `today()` of `worker/monthly.ts`, moved to `shared/logic.ts`. `PAST` uses `strftime('%Y','now','+3 hours')`; home and `dayNo` in `worker/cache.ts` use the same day. Pages use the `today` sent by the server, not the clock of the device. Test: at 2026-12-31T22:00Z today is 2027-01-01 on home, Tasks and PDCA.
- Only a value of the form YYYY-MM-DD counts as a date. Any other text is never due, never overdue and never guessed.
- One master for each register: the setting `app_master` (list of register codes, empty at release) decides which registers + Add offers. A register still synced from Excel is not offered on the live site; on the test copy the list is filled. Stage 4 adds FND and AUD.
- No client names, finding text or people's names in tests, commits or logs.
- A changed response shape raises `CODE_VERSION` in `worker/cache.ts`. A changed `menu.js` raises its `?v=` in every page that loads it.
- Text at least 13 px, touch targets at least 44 px, no sideways page scroll at 360 px, keyboard use and visible focus everywhere. Blue-led design, dates `dd-MMM-yyyy`, plain English.
- No register data is stored on the phone. No service worker, because offline use is not wanted.

## Review Focus

1. A register is cleared and loaded again from Excel, so its records get new ids: links still point to the right record. (Task 2)
2. Two records carry the same report or finding number: the automatic link lists both and never picks one. (Task 2)
3. The number of overdue items on the task page differs from the home page, or changes at midnight in one place only: must be impossible, because both use the same conditions and the same day. (Task 4)
4. Save pressed on a short form while a required field is hidden under "More details": the part opens, the field is named, nothing is saved. (Task 7)
5. The connection drops while saving and the entry is sent again: one record, not two. (Task 7)
6. A user without the right for audits opens Tasks after an administrator did: no audit, no audit count. (Task 4)
7. Fingerprint removed from the device, or the site moved to another address: the password still works. (Task 9)

## File Structure

| File | Responsibility |
|---|---|
| `shared/track.ts` (new) | Track of a record, in code and as an SQL expression |
| `shared/links.ts` (new) | Link kinds, allowed register pairs, automatic link rules |
| `shared/pdca.ts` (new) | PDCA step of a record and what it waits for |
| `shared/calendar.ts` (new) | Fixed quality rhythm of a year |
| `shared/shortform.ts` (new) | First-screen fields of each register |
| `shared/sqlrules.ts` (new) | `PAST`, `DONE`, `CLOSED`, moved out of `worker/routes/stats.ts` |
| `worker/routes/links.ts` (new) | `/api/links/*` |
| `worker/routes/worklist.ts` (new) | `/api/worklist/tasks`, `/calendar`, `/pdca` |
| `worker/passkey.ts` (new) | `/api/auth/passkey/*` |
| `src/pages/Tasks.tsx`, `QualityCalendar.tsx`, `Pdca.tsx`, `Unlinked.tsx` (new) | Tasks, calendar, PDCA, references without a link |
| `src/components/Links.tsx` (new) | "Comes from" and "Leads to" on a record |
| `src/components/BottomBar.tsx` (new) | Phone bar with + Add |
| `public/manifest.webmanifest`, `public/brand/app-*.png` (new) | Installation |
| `public/qms/menu.js` | New grouping of the menu |
| `tools/base/*.test.ts` (new) | Tests; script `test:base` |

---

### Task 0: Clickable preview

- [x] Preview in `13 Redesign Preview/base-preview/`, sample data only, shared as a private page: new menu, Tasks, Calendar, PDCA, a finding with its links, short form, phone view. No app code.
- [x] Approved by the user on 22-Dec-2026, without changes. Changes asked for are written into this plan first.
- [x] Decided with the approval: the recommendation of each line applies.

| No. | Question | Recommendation |
|---|---|---|
| 1 | The website treats everything dated before the current year as finished. From 1 January 2027, open findings of 2026 would leave the overdue lists. Keep open ones visible? | Yes, until they are closed |
| 2 | + Add for findings and audits now, or when these registers leave Excel (stage 4)? | In stage 4, so that a number is never given twice |
| 3 | Phone bar: Tasks in the place of Ask (Ask moves to More)? | Yes |
| 4 | MRM, MRM actions, certificates and ISO transition have no QMS / PROJECT column. Always Corporate QMS? | Yes |

- [ ] To tell the user in the handover: the finding limit stays at 90 days in this stage; the approved times (QSP-07, QSP-21) come with stage 4.

### Task 1: Track of a record

**Files:** Create `shared/track.ts`, `tools/base/track.test.ts`; add `"test:base": "node tools/run-tests.mjs tools/base"`.

**Interfaces:**
- Produces: `type Track = 'QMS' | 'PROJECT'`; `trackOf(code: string, row: { primary?: unknown; won?: unknown }): Track | null`; `trackSql(alias?: string): string` (an SQL expression giving `'QMS'`, `'PROJECT'` or NULL); `TRACK_LABEL: Record<Track, string>` = `{ QMS: 'Corporate QMS', PROJECT: 'Project' }`.

Order of the rule: (1) The register has a column `primary` (AUD, FND, RFI, TRN, CFB, LLR, RSK, OPP, KPR): `PROJECT`, `PROJECTS` → PROJECT; `QMS`, `QUALITY`, `IMS` → QMS; blank or anything else → null, and the WON is not used. (2) The register has no such column: `MRM, MRA, CRT, ITT` → QMS (only after a yes to question 4, else null); WON `1010010` → QMS; another 7-digit WON → PROJECT; else null. Both sides remove spaces, tab, CR, LF and the fixed space (SQL: `TRIM(x, char(32,9,10,13,160))`), and a final `.0` of the WON.

**Access of project users, prepared here:** migration 10 adds `users.wons TEXT` (JSON list; NULL = all projects). `worker/lib.ts` gets `projectSql(user, alias?): string` and `maySee(user, record): boolean`. All routes of this stage and the record routes (list, open, create, change, export) use them, and the list is part of every cache key of those routes. Nobody has a list yet, so nothing changes for the present users. Files: also `worker/schema.ts`, `worker/lib.ts`, `worker/routes/auth.ts` (`loadSession`), `worker/routes/records.ts`.

- [ ] **Step 1: Write the failing tests**

```ts
test('the register column decides, not the WON', () => {
  assert.equal(trackOf('AUD', { primary: 'QMS', won: '2350040' }), 'QMS');
  assert.equal(trackOf('FND', { primary: 'PROJECT', won: '1010010' }), 'PROJECT');
  assert.equal(trackOf('LLR', { primary: 'Projects' }), 'PROJECT');
  assert.equal(trackOf('OPP', { primary: 'IMS', won: '1010010' }), 'QMS');
});
test('without the column the WON decides, then the register, else not set', () => {
  assert.equal(trackOf('NFI', { won: '2350040' }), 'PROJECT');
  assert.equal(trackOf('PPL', { won: '1010010' }), 'QMS');
  assert.equal(trackOf('CAI', {}), null);
  assert.equal(trackOf('AUD', { won: '2350040' }), null); // blank column: not set, not guessed
  assert.equal(trackOf('AUD', { primary: 'QMS\n' }), 'QMS');
  assert.equal(trackOf('WLD', { won: 'n/a' }), null);
});
```
Third test: for 40 invented rows over all registers and every value above, `SELECT ${trackSql()} FROM records` on `testDb()` equals `trackOf` row by row. Fourth test: `a user limited to one WON gets no record, count, task, link text or audit lookup of another WON and cannot save to it; NULL sees everything as today`.

- [ ] **Step 2:** Run `npm run test:base`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement. `trackSql` reads `json_extract(data,'$.primary')`, `won` and `register`.
- [ ] **Step 4:** Run `npm run test:base`. Expected: PASS.
- [ ] **Step 5:** Commit `Track of a record: corporate QMS or project`.

### Task 2: Links between records

**Files:** Create `shared/links.ts`, `worker/routes/links.ts`, `tools/base/links.test.ts`; modify `worker/schema.ts` (migration 10), `worker/index.ts` (`app.route('/api/links', linkRoutes)` before `/api` record routes), `worker/cache.ts` (`changesData` returns false for `/api/links`).

**Interfaces:**
- Migration 10 (one entry for the whole stage, written in task 1 and extended here): `record_links (id INTEGER PRIMARY KEY AUTOINCREMENT, from_id INTEGER NOT NULL, from_reg TEXT NOT NULL, from_key TEXT NOT NULL, to_id INTEGER NOT NULL, to_reg TEXT NOT NULL, to_key TEXT NOT NULL, kind TEXT NOT NULL, note TEXT, created_by TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE (from_id, to_id, kind))`; indexes on `from_id`, `to_id`, `(from_reg, from_key)`, `(to_reg, to_key)`.
- `from_key` and `to_key` hold the UID for AUD and CFB when present, and `row_key` for all other registers. A finding is therefore known by report and finding number, because all findings of one report share the UID. When the key is empty or more than one live record has it, the link shows `unclear: true` with the key text and never picks one. Stored links of a record are read by its id and also by (register, key), so a reloaded record shows them on both sides; the check for the same link uses the keys too.
- Migration 10 adds three indexes, and the queries use exactly the same expressions: `ix_link_report ON records(register, UPPER(TRIM(report_no))) WHERE register IN ('AUD','FND','CAI')`; `ix_link_training ON records(UPPER(TRIM(json_extract(data,'$.finding_ref')))) WHERE register = 'TRN'`; `ix_link_risk ON records(UPPER(TRIM(json_extract(data,'$.risk_ref')))) WHERE register = 'FND'`. Queries repeat the WHERE text of the index and write `+deleted = 0`.
- `KINDS: Record<string, { from: string; to: string }>` with exactly these wordings:

| Kind | On the first record | On the second record |
|---|---|---|
| `raised` | Findings raised | Raised in |
| `action` | Corrective action | Action for |
| `risk` | Risk | Risk seen from |
| `lesson` | Lesson learned | Lesson from |
| `training` | Training given | Training because of |
| `improve` | Improvement or opportunity | Improvement from |
| `review` | Management review action | Decided because of |
| `related` | Related record | Related record |

- `AUTO: { kind; from: string; to: string; match: 'report_no' | 'report+finding' | 'uid' ; fromField: string; toField: string }[]`: AUD→FND by equal `report_no` (`raised`); FND→CAI by equal report and finding number (`action`); FND→TRN where TRN `finding_ref` equals a finding number that only one live finding has, or is exactly report number and finding number separated by space, `/` or `-` (`training`); a UID or a repeated number is not linked; FND→RSK where FND `risk_ref` equals RSK `uid` (`risk`). Equal means the same text after trimming, without regard to capitals. No partial match. Empty values and `N/A, NA, NIL, NONE, TBC, TBA, -, --` never match, in any rule.
- `GET /api/links/:id{[0-9]+}` → `{ from: LinkRow[]; to: LinkRow[] }`, `LinkRow = { link: number | null; kind: string; label: string; auto: boolean; note: string | null; gone: boolean; unclear: boolean; record: { id: number; register: string; no: string; text: string; status: string | null } | null }`. `from` is "Comes from", `to` is "Leads to". At most 100 rows on each side; when there are more, `more: number` says how many.
- `POST /api/links` `{ from, to, kind, note? }`; `DELETE /api/links/:link`; `GET /api/links/find?register=&q=` → up to 20 records of one register (not RFI or WRR).
- `GET /api/links/unmatched?register=&after=` → `{ id, register, no, field, value, matches }[]`, pages of 100: records whose TRN `finding_ref` or FND `risk_ref` is filled, is no placeholder, and matches no record or more than one. `/find` and `/unmatched` are registered before `/:id`.
- Rights: reading a link needs `view` on both registers; a record the user may not see is left out and counted in `hidden`. Making or removing needs `edit` on the first record's register and `view` on the second.

- [ ] **Step 1: Write the failing tests** (on `testDb()`, through a small Hono app that sets the test user, turns `HttpError` into its status and mounts `linkRoutes`, as in `tools/report/monthly-api.test.ts`; the worklist tests do the same)
  - `a link made on one record shows on both, with its own wording`
  - `the same link twice is refused with 409`; `a record cannot be linked to itself` (400); `an unknown kind is refused` (400)
  - `an audit shows its findings without a stored link`, and `two audits with the same report number are both shown`
  - `a report number that differs only in part is not linked` (`IAR-1-26` and `IAR-10-26`)
  - `after the register is cleared and loaded again the link leads to the new record`: soft-delete the target, insert it again with the same UID, expect `record.id` = the new id and `gone` = false
  - `three findings with one UID are loaded again: the link leads to the finding with the same report and finding number, seen from both sides`
  - `OBS-1 in two reports gives no training link and stands on the list of unmatched references`
  - `an audit and a finding with report number N/A are not linked`
  - `a target that no longer exists is shown as gone, not hidden`
  - `a user without the right for one register gets hidden: 1 and no text of that record`
  - `making a link writes the audit log and does not make the dashboards old` (`changesData('POST','/api/links',200)` is false)
  - `opening the links of one record never reads a whole register`, using `plan()`: every step on `records` names one of the three new indexes, `ix_records_uid`, `ix_records_key` or the primary key, and never `ix_records_reg` or `SCAN`
- [ ] **Step 2:** Run `npm run test:base`. Expected: FAIL.
- [ ] **Step 3:** Implement. A record is found by id; when it is deleted, by register and key among the live records.
- [ ] **Step 4:** Run `npm run test:base` and `npm run test:sync`. Expected: PASS.
- [ ] **Step 5:** Commit `Real links between records`.

### Task 3: PDCA step

**Files:** Create `shared/pdca.ts`, `tools/base/pdca.test.ts`; move `CLOSED_RE` from `src/pages/RegisterPage.tsx` to `shared/logic.ts` and import it in both.

**Interfaces:**
- `type Step = 'PLAN' | 'DO' | 'CHECK' | 'ACT' | 'DONE'`; `pdcaOf(code: string, d: Record<string, unknown>, today: string): { step: Step; waits: string } | null`; `PDCA_REGISTERS = ['AUD','TRN','FND','RSK','OPP','LLR','CFB','CAI','MRA','ITT']`. Other registers give null. Statuses are compared trimmed and without regard to capitals. The first matching row counts.

| Register | Condition, first match | Step | Waits for |
|---|---|---|---|
| AUD, TRN, FND, LLR, CFB | main date before this year, own status finished | DONE | |
| AUD, TRN, FND, LLR, CFB | main date before this year, own status still open | null, counted as `earlier` | |
| all | status Cancelled | DONE | |
| AUD | status Closed | DONE | |
| AUD | Postponed, no actual date | PLAN | New date |
| AUD | no actual and no plan date | PLAN | Planned date |
| AUD | no actual date, plan date from today | PLAN | Planned date |
| AUD | no actual date, plan date before today | DO | Audit is overdue |
| AUD | `ncr_status` or `obs_status` is Open, or holds a number above 0 followed by Open | ACT | Findings still open |
| AUD | otherwise (as in the approved preview: the register ends most audits with Conducted) | DONE | |
| TRN | no actual date | PLAN, or DO when overdue | Planned date / Training is overdue |
| TRN | actual date, no evaluation and no feedback % | CHECK | Effectiveness check |
| TRN | otherwise | DONE | |
| FND | type AFI, open | ACT | Decide on the improvement |
| FND | Closed, type NCR, no root cause or no corrective action | ACT | Root cause and action missing |
| FND | Closed, type NCR, effectiveness result empty or Pending | CHECK | Effectiveness check |
| FND | Closed, effectiveness result Not effective | ACT | New corrective action |
| FND | Closed | DONE | |
| FND | no correction and no corrective action | ACT | Correction, root cause and action |
| FND | NCR without root cause | ACT | Root cause |
| FND | NCR without corrective action | ACT | Corrective action |
| FND | otherwise | ACT | Evidence and closing |
| CFB | Closed | DONE | |
| CFB | Complaint without action | ACT | Action |
| CFB | otherwise | CHECK | Review |
| CAI | CLOSED | DONE | |
| CAI | otherwise | ACT | Action in progress |
| RSK, OPP | status in `closedStatuses` of the register | DONE | |
| RSK, OPP | no mitigation (RSK) or no action (OPP) | PLAN | Mitigation / Action |
| RSK, OPP | otherwise | DO | Mitigation / Action in progress |
| LLR | status Closed or Implemented | DONE | |
| LLR | no action | PLAN | Action |
| LLR | otherwise | ACT | Apply the lesson |
| MRA, ITT | finished status (`CLOSED_RE` of `RegisterPage.tsx`) | DONE | |
| MRA, ITT | target before today | DO | Action is overdue |
| MRA, ITT | otherwise | DO | Action in progress |

- [ ] **Step 1:** Write one test for each table row, plus `a closed NCR of this year without an effectiveness result is in Check` `a closed finding of last year is Done; an open one is never shown as Done`, and `0 Open / 2 Closed means no open finding`.
- [ ] **Step 2:** Run. Expected: FAIL. **Step 3:** Implement. **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `PDCA step of a record`.

### Task 4: Task list

**Files:** Create `shared/sqlrules.ts`, `worker/routes/worklist.ts`, `src/pages/Tasks.tsx`, `tools/base/tasks.test.ts`; modify `worker/routes/stats.ts` (home and Tasks use the same conditions from `shared/sqlrules.ts`; one home condition changes: a training is overdue from the day after its planned date, as on the register page), `worker/index.ts`, `src/App.tsx` (`/tasks`), `worker/cache.ts` (`CODE_VERSION`).

**Interfaces:**
- `GET /api/worklist/tasks` → `{ today: string; tasks: Task[]; counts: Record<TaskKind, { overdue: number; soon: number }> }`; `Task = { kind: TaskKind; id: number | null; register: string | null; no: string; text: string; due: string | null; days: number | null; won: string | null; track: Track | null; owner: string | null; to: string }`; `days` is negative when overdue.

| `TaskKind` | Source | Due |
|---|---|---|
| `audit` | AUD not conducted, not cancelled or postponed | plan date |
| `finding` | FND not closed | the earlier of issue date + `FINDING_DAYS` (90) and `ca_target`; an open AFI has no due date |
| `training` | TRN not conducted, not cancelled | plan date |
| `mrm` | MRA not finished | target |
| `certificate` | documents not Withdrawn, PCR, ASM, CRT with expiry date; the same certificate number in CRT and documents is listed once | expiry date |
| `welder` | WLD continuity date, not inactive | due date |
| `document` | documents with review date, not withdrawn | review date |
| `transition` | ITT not finished | target |
| `review` | quick-raise submissions waiting | day of entry + 2 days |

- "Soon" is 30 days; certificates and documents 120 days; welders 60 days. All overdue tasks are returned; the page never cuts the list silently.
- A record without any date is listed at the end under "No date", with `due` and `days` = null, and does not count as overdue.
- Rights: each kind, and each register in `/calendar` and `/pdca`, needs `view` on `MODULE_OF_REGISTER`; documents need `documents`, submissions need `findings`, `/audit` needs `audits`. The cache key is path, query, the sorted list of modules the user may view, and the project list of task 1. Counts, steps and process rows contain only what the user may view.
- `earlier: { register, n }[]`: open records of earlier years. The page shows "n records of earlier years are still open" with a link. After a yes to question 1 they are listed as tasks instead.

- [ ] **Step 1: Write the failing tests:**
  - one row for each kind just inside and just outside its limit
  - `overdue audits, findings, trainings and MRM actions equal those of the home page` on the same data, including a finding 100 days old with a target next month, one 10 days old whose target has passed, an open AFI, and an audit and a training planned for today
  - `all rights first, then a user without audits, and in the other order: each gets only the own list and counts`
  - `a target that says TBC gives issue date + 90 days`; `an ISO transition row without target is listed under No date`
  - with today = 2027-01-05: an MRM action raised 2026-10-20 with target 2027-01-02 is overdue on home, Tasks and PDCA; a certificate issued in 2024 that expires in 2027-02 is listed
  - `a withdrawn document is not listed; one certificate in both places is listed once`
- [ ] **Step 2:** Run. Expected: FAIL. **Step 3:** Implement with `cached(..., { parts: true })` and one batch.
- [ ] **Step 4:** Build the page: groups Overdue, Next 7 days, Later; filters Track, Kind, WON; count on each filter; empty state "Nothing is due". Each line opens the record.
- [ ] **Step 5:** Run all tests, `npm run typecheck`. Expected: PASS. Commit `Task list`.

### Task 5: Quality calendar and PDCA page

**Files:** Create `shared/calendar.ts`, `src/pages/QualityCalendar.tsx`, `src/pages/Pdca.tsx`, `tools/base/calendar.test.ts`; modify `worker/routes/worklist.ts`, `src/App.tsx` (`/calendar`, `/pdca`).

**Interfaces:**
- `rhythm(year: number): { date: string; exact: boolean; kind: 'update' | 'mrm' | 'week' | 'policy'; title: string }[]`. `exact: false` means only the month is known and the page shows it as "in October", never as a day.
  - monthly update: second Thursday of each month, exact
  - full-year MRM: March; half-year MRM: October; World Quality Week: November; Quality Policy review: 01-Jun of 2028, 2030 ... , exact
- `GET /api/worklist/calendar?year=` → `{ items: { date; kind; title; register; id; done: boolean; track }[] }` from AUD, TRN, EVT, MRM, MRA, CRT, PCR and documents. `mrm` is replaced only by an MRM record, or an EVT record of type MRM, that is not cancelled and whose actual date, else plan date, is in the same month; `week` only by an EVT record of type World Quality Week that is not cancelled. Other rhythm entries are never replaced.
- From CRT the calendar takes `expiry_date`, `next_surveillance` and `recert_due`, as kind `certificate`, or `dnv` when the certifying body is DNV. A real date is shown on its day; a month and year only in that month; any other text is listed under "Date not clear".
- `GET /api/worklist/pdca?track=` → `{ steps: Record<Step, number>; rows: { by: 'process' | 'project'; key: string; PLAN; DO; CHECK; ACT }[]; earlier: { register, n }[]; items: { id; register; no; text; step; waits; won; track }[] }`. Only the current year and standing registers are read. The worker reads the needed fields as columns; it does not parse whole records.

- [ ] **Step 1: Write the failing tests:** `the second Thursday of January 2027 is 14-Jan and of April 2027 is 08-Apr`; `the policy review is listed in 2028 and not in 2027`; `an MRM held in March removes the planned March entry, one held in February does not`; `a client visit in November leaves World Quality Week`; `a cancelled MRM in March leaves the planned entry`; one test for each kind of CRT date; `a year outside 2015 to 2100 is refused`; `the PDCA counts equal pdcaOf over the same rows`.
- [ ] **Step 2:** Run. Expected: FAIL. **Step 3:** Implement. **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Pages: calendar as month grid on PC and as list on phone, with previous and next month, Today, and filters; PDCA as four columns with counts, then the table with a switch By process / By project, then the items. The page says that objectives and KPI results follow in stage 8. Commit `Quality calendar and PDCA page`.

### Task 6: Record page: track, step and links

**Files:** Create `src/components/Links.tsx`; modify `src/pages/RegisterPage.tsx` (drawer, track filter), `src/components/Grid.tsx` only if the filter needs it.

- [ ] Drawer shows track, PDCA step with "waits for", then "Comes from" and "Leads to". Add link: choose kind, register, search, pick; at once visible; remove asks first. Automatic links carry the word "by number" and cannot be removed.
- [ ] Registers with a track get a filter All / Corporate QMS / Project / Not set, kept in the address as `track=`. Export follows the filter and names it in the file name.
- [ ] Page "References without a link" (`/unlinked`) under Reports and formats, from `/api/links/unmatched`; each line opens the record, where the link is chosen.
- [ ] Browser check on the test copy: finding with audit, finding without, 375 px and 1280 px, keyboard only, no console errors. Commit `Track, step and links on a record`.

### Task 7: Short forms and + Add

**Files:** Create `shared/shortform.ts`, `src/components/BottomBar.tsx`, `tools/base/shortform.test.ts`; modify `src/components/RecordForm.tsx`, `src/pages/RegisterPage.tsx`, `src/components/QShell.tsx`, `worker/core.ts`, `worker/routes/records.ts`, `worker/index.ts` (daily clean-up).

**Interfaces:**
- `SHORT: Record<string, string[]>` from design section 5: FND `report_no, finding_type, finding_no, process, location, description, recipient`; AUD `primary, sub_category, ext_int, won, plan_date, process, auditor`; CFB `sub_category, id_date, client, won, description`; TRN `subject, primary, won, plan_date, process, conducted_by`; NFI `nfi_no, po_no, won, required_date, location, tpi_agency, result`. `SHORT_WHEN`: TRN shows `actual_date, participants` when conducted; CFB shows `s1` to `s10` for a Customer Satisfaction Survey. The test checks that every key exists in its register.
- `RecordForm` gets `first?: string[]`; without it the form is as today. The other fields stand under "More details (n)". The part opens by itself when it holds a flagged field or a missing required one.
- `GET /api/worklist/audit?report=` → `{ matches: { id, primary, sub_category, ext_int, won, client, issue_date, auditor }[] }`, exact number only. `issue_date` is the actual date of the audit, or null; the plan date is never used. One match fills the form, several are shown for choice, none fills nothing.
- Finding number, INTERNAL: the server gives an empty `finding_no` before the duplicate check, in the style of the register: the next free `OBS-n` or `AFI-n` within the report, or the next number of the yearly NCR series (26/228, 26/229). The form shows the expected number. EXTERNAL: typed as issued; saving without it names the field.
- `create_requests (id TEXT PRIMARY KEY, record_id INTEGER, at TEXT NOT NULL)` in migration 10. The form makes one random `request_id` for each entry and keeps it until the save is confirmed. `POST /api/records/:code` writes the id with INSERT OR IGNORE before the duplicate check; when it exists already, the stored record is returned, or 409 "still being saved" while `record_id` is empty; when the save is refused, the id is deleted. Rows older than 7 days are deleted daily.

- [ ] **Step 1: Write the failing tests:** `every short form key exists`; `required fields that are not on the first screen are either filled from the audit or shown` (function `hiddenRequired(cfg, value, first): string[]`); `an unknown report number gives no match`; `two audits with one number are both returned`; `two observations of one new report are saved as OBS-1 and OBS-2, and an AFI of the same report as AFI-1`; `the same training sent twice with one request_id gives one record`; `+ Add offers no register that is not in app_master`; one test for each `SHORT_WHEN` rule.
- [ ] **Step 2:** Run. Expected: FAIL. **Step 3:** Implement. **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Finding form: typing a report number fills category, WON, client and date from the audit, shown as "from audit IAR-..", and they can be changed. "Save and add another" keeps report number, audit details, process and location, and clears the finding number. Entries stay in the open tab when saving fails and can be sent again. A blank client is filled from the WON in every form. "Add photos" sends them to `/api/item/:id/attachments` after saving; when one fails, the record stays, the photo is named and can be sent again.
- [ ] **Step 6:** + Add in the top bar (PC) and in the middle of the phone bar: Finding, Audit, Training, Customer feedback, NFI; only those the user may create and that are in `app_master`; when none is offered, the button is not shown. Phone bar after a yes to question 3: Home, Tasks, + Add, Registers, More; else as approved: Home, Registers, + Add, Ask, More.
- [ ] **Step 7:** Browser check with Review Focus 4. Commit `Short forms and + Add`.

### Task 8: New menu and installation

**Files:** Modify `public/qms/menu.js`, `public/qms/index.html`, `index.html`, `src/components/QShell.tsx`, `src/App.tsx`, `public/qms/core.js` or `app.js` where they read `NAV`; create `public/manifest.webmanifest`, `public/brand/app-192.png`, `app-512.png`, `app-maskable-512.png`, `apple-touch-icon.png`; test `tools/base/menu.test.ts`.

Menu groups, with the present hubs inside. Every present address keeps working.

| Group | Entries |
|---|---|
| Home | Command centre, Tasks, Quality calendar, PDCA |
| Corporate QMS | QMS Documents & Plans, Customer Feedback |
| Projects | Projects & Work Orders, Inspection & Welding |
| Findings and improvement | Audit & Findings, Insights & Patterns |
| People and culture | People & Training, Quality Culture |
| Reports and formats | Reports & Forms, Registers, Ask the QMS, References without a link, Upload & Admin |

Entries that change their hub: tab `risk` and registers RSK, OPP → Audit & Findings; tabs `card`, `welders` and registers WLD, WQT → People & Training; DOS, SIN → Projects & Work Orders (which gets `regs`). Old addresses forward to the new place; the right needed for each entry stays as it is.

- [ ] **Step 1: Write the failing test:** loads the menu file; every hub of the present file is in exactly one group; every register of `shared/registers.ts` except TLB and PHO is in a hub (TLB has its page); every address in the menu of commit `b2f38a7` still opens; the moved tabs and registers stand in their new hub, and `hubOf` gives that hub for their address.
- [ ] **Step 2:** Run. Expected: FAIL (new groups missing). **Step 3:** Implement; new entries `tasks`, `calendar`, `pdca` use `href`. **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Manifest: name "TRAGS QA/QC", start `/app/home`, scope `/`, display `standalone`, colours `#061433` and `#f2f5fb`, shortcuts Add finding and Tasks. Icons from the blue TRAGS logo on its light plate. A link opened from the app stays in the app. When the 12-hour sign-in ends, the app shows the sign-in page and then returns to the page that was open.
- [ ] **Step 6:** Browser check: Chrome offers "Install"; the manifest has no warnings; sign out and the public page work. Commit `New menu and installable app`.

### Task 9: Fingerprint and Face ID sign-in

**Files:** Create `worker/passkey.ts`, `tools/base/passkey.test.ts`; modify `worker/schema.ts` (migration 11), `worker/routes/auth.ts` (export `createSession`), `src/pages/Auth.tsx`, `package.json`.

**Interfaces:**
- Migration 11: `passkeys (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, public_key BLOB NOT NULL, counter INTEGER NOT NULL DEFAULT 0, name TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), last_used TEXT)`; `passkey_challenges (challenge TEXT PRIMARY KEY, purpose TEXT NOT NULL, user_id INTEGER, expires_at TEXT NOT NULL)`. Sign-in accepts only `login`, registration only `register` of the same user.
- `/api/auth/passkey/register/options` and `/register` (signed in, present password asked again), `/login/options` and `/login`, `GET /` and `DELETE /:id`. They are mounted inside `worker/routes/auth.ts`, before the session check; registering, listing and removing call `loadSession` as `/password` does and answer 401 without it. A user lists and removes only own keys.
- `/login/options` allows 20 calls an hour for each address through `rate_limits`, checked by a read before any write, and deletes expired challenges.
- A password reset by an administrator and the deactivation of a user delete the user's keys (`worker/routes/admin.ts`).

- [ ] **Step 1: Write the failing tests** with a software key made by WebCrypto (ES256) and one RS256 key for Windows Hello: sign-in works; wrong origin, wrong site, used challenge, expired challenge (5 minutes), changed signature, missing user verification, and an inactive or locked user are each refused with the same text; a registration challenge used for sign-in is refused; the 21st call in an hour is refused without a write; a password reset removes the keys; removing a key ends its use; `must_change_pw` still leads to the password page.
- [ ] **Step 2:** Run. Expected: FAIL. **Step 3:** Implement with `@simplewebauthn/server`; user verification `required`; challenges are deleted on first use. The password, the 12-hour limit and the lock after 5 failures stay as they are.
- [ ] **Step 4:** Run. Expected: PASS. Measure the CPU time of `/login` in `wrangler dev`; above 8 ms stop and report before going on.
- [ ] **Step 5:** Sign-in page: button "Use fingerprint or Face ID" only when the device supports it; Password page: list of devices, add, remove. Commit `Fingerprint and Face ID sign-in`.

### Task 10: Whole check and handover

- [ ] `npm run typecheck`, `npm run build`, all five test scripts. Expected: no failure.
- [ ] Compare the new and old version on the test copy with random changes, as done for b2f38a7: all present page answers equal, except those this plan changes. Rows read after one edit over the nine main pages plus Tasks, Calendar and PDCA: below 150,000.
- [ ] Browser: every menu entry at 375, 768, 1280 and 1920 px without console errors, clipped text or sideways scroll; reduced motion; keyboard.
- [ ] Independent review of the whole branch; correct what is confirmed.
- [ ] Test copy for the user with a one-page list of what to try. Update README, CLAUDE.md and the design document.
- [ ] Handover note names every change of the home page (training day, AFI, MRM actions) and the older dashboard routes that do not use the project list of task 1 yet; they must do so before the first project user is created.
- [ ] After approval only: backup, push, check the live site, keep the former version ready.
