# TRAGS QMS App: Short Design

Date: 22-Dec-2026. Status: **sections 1 to 15 and the clickable preview approved by the user on 22-Dec-2026. Sections 16 to 20 (audit lifecycle, monthly report, syncing, set-up, new build order) and the stage 2 plan approved the same day.**

## 1. Purpose
One app for the whole quality management system, with the same design and content as the website, where records are entered quickly and correctly. The app becomes the master record. Excel becomes a file the app produces.

## 2. Decided by the user
| Point | Decision |
|---|---|
| Master record | The app. New records are entered in the app first |
| Users | One user for now (QA/QC Coordinator). Others can be added later |
| Offline | Not needed |
| Excel registers | Only the user types into them |
| Build route | Installable app made from the existing website |

## 3. Ways considered
| Way | Result |
|---|---|
| **Installable app from the website** | **Chosen.** Same design, data and sign-in; one system to maintain; no store |
| Installable app, then store versions | Possible later without rebuilding; adds fees and store review |
| Separate new app | Not chosen; every change made twice and the design drifts |

## 4. What you will see
Phone:

    +------------------------------+
    | TRAGS logo           Search  |
    | Needs action today           |
    |  Overdue | Due 7 days | New  |
    | KPI cards (tap to open)      |
    | Recent records               |
    +------------------------------+
    | Home  Registers (+) Ask More |
    +------------------------------+

- **PC:** the present side menu and pages, in the app's own window with its own icon, plus the same **+ Add** button.
- **All 13 menu areas and 34 registers** stay available. "More" on the phone opens the full menu.
- Same colours, logo, cards and charts as the website.

## 5. Data entry (inputs)
**Short forms.** Each form shows the needed fields first and the rest under "More details". Lists are offered wherever the register has them. A blank client is filled from the WON.

| Register | Asked first |
|---|---|
| Finding | Audit / report no. (then category, WON, client and date are taken from that audit), finding type, process, location, description, recipient, photos |
| Audit plan | Category, sub category, internal / external, WON, plan date, department, auditor |
| Customer feedback | Type, date, client, WON, description; survey scores only for a survey |
| Training | Subject, category, WON, planned date, department, trainer; actual date and participants when conducted |
| Source inspection (NFI) | NFI no., PO, WON, required date, location, agency, result |

- **Save and add another** keeps the audit details, for reports with several findings.
- UID and TRAGS finding numbers are assigned by the app. Client reference numbers are typed as issued.
- Exact duplicates are refused, as today.
- If the connection drops, the form stays open with the entries and can be sent again.
- Ways to enter: typing, photo, document upload, and speaking with the phone keyboard's microphone. English only.

## 6. The agent (Ask QA/QC, extended)
| It does | It never does |
|---|---|
| Answers from the registers and documents, as today | Approve, sign, close or delete |
| Drafts a new record from text, speech, photo or document | Save without the user pressing Save |
| Drafts a change to a record, showing old and new values | Guess: a missing or unsure value is left blank or marked red with the reason |
| Opens the right page or filter, and prepares a file | Show data outside the user's access |

## 7. Outputs
- Dashboards and KPIs, same figures as the website.
- Registers in the exact TRAGS Excel format (already available for 19 registers, including all those in section 5).
- NCR F21, F257, F271, and the monthly report, using the existing formats. Signatures stay blank.
- One daily alert, about 07:00 Doha time: overdue findings, audits in the next 7 days, certificates and welder qualifications close to expiry, new quick-raise submissions. The alert shows counts only; details open after sign-in.

## 8. Moving from Excel to the app
Only one place may be the master for a register at any time.

1. **Findings and Audit Plan together.** They are linked: saving an audit finding updates its audit row, and adds the row when it is missing.
2. Customer Feedback and Training.
3. Source inspection (NFI) and the smaller registers.
4. **RFI and Weld Repair stay as monthly Excel uploads for now.** They hold thousands of rows and are not practical for one person to key in. They move when site inspectors join.

For each move:
- Run a last sync, then compare record counts and every field between Excel and the app. Differences are listed for the user's decision.
- Take a backup, then remove that file from the daily sync.
- Save the app's export over the server copy, so colleagues do not read an old register.
- To go back: export from the app first, then put the file back in the sync.

After a register moves, new rows must no longer be added to its Excel file, including through the Claude Excel register skills.

## 9. Security
- Fingerprint or Face ID sign-in is added. The 12-hour sign-in limit and the password stay.
- No register data is stored on the phone; only the app's screens and icons are.
- Every change stays in the record history with name and time.

## 10. Build order

**Replaced by section 20.** Kept here as the first approved version.

| Stage | Result | User's check |
|---|---|---|
| 1 | Clickable preview: phone and PC, with the Finding form and agent | Approve the look and steps |
| 2 | Installable app, short forms for Findings and Audit Plan, fingerprint / Face ID | Try with test records on a test copy |
| 3 | Findings and Audit Plan move from Excel to the app | Approve the comparison list |
| 4 | Agent drafts records and changes | Try with real examples |
| 5 | Daily alert | Confirm the content |
| 6 | Remaining registers, in the order of section 8 | Approve each move |

Each stage goes live only after the user's approval.

## 11. Accepted when
- The app installs and opens on the user's phone and PC, and shows the same figures as the website.
- A finding from an existing audit can be saved with the first-screen fields only.
- The exported register opens in Excel in the TRAGS format and matches the app record by record.
- No register is written by both Excel and the app.
- The agent saves nothing without the user's confirmation.

## 12. Not included now
Offline use, store versions, other users' home pages, Arabic, and changes to the public page.

## 13. My calls, please check
1. RFI and Weld Repair stay on monthly Excel upload for now.
2. Findings and Audit Plan move first, together.
3. Alert content and the 07:00 time.
4. Fingerprint / Face ID instead of a longer sign-in time.

## 14. Two points to confirm
1. **Looker Studio report:** if it reads the Excel registers, it will show old figures after a register moves, unless the export is saved to its source or the app's dashboards replace it.
2. **Audit status:** today the website sets an audit to Closed when all its findings are closed or cancelled and it has an actual date. Keep this, or ask the user first?

## 15. Added: documents, formats and one-tap reports

**User's request (22-Dec-2026):** every report easy to export in the TRAGS format; all TRAGS formats indexed and kept up to date in the app; formats created and managed in the app; the four ISO document levels standardized. The user is redesigning the formats now and will add them afterwards.

### 15.1 The four levels
| Level | Content |
|---|---|
| ISO 1 | Quality policy, quality manual, objectives and yearly plans, ISO / ASME / company certificates |
| ISO 2 | Procedures (QSP) |
| ISO 3 | Work instructions |
| ISO 4 | Formats (F numbers) |

The website already stores documents by these levels with revision history. The app keeps that and adds the points below.

### 15.2 What the document folder shows today
- Level 4 has 445 files. 166 of them are in the old Excel / Word types (.xls, .doc).
- 19 format numbers are carried by more than one file, for example F271, F257, F23 and F46. Some are the same format in two file types; others need a decision.
- Two formats (Electrical ITR, Instrument ITR) have no F number.
- Level 3 holds one file only, a list of procedures. The Quality Manual sits in the Level 2 folder.
- Only three formats (F21, F257, F271) can be filled from a record today.

### 15.3 Format manager
- **Index:** number, title, level, revision, date, owner, linked register, status. Search and filter; export as the master list.
- **Status:** Draft, Current, Superseded, Withdrawn. One Current revision per number. A number cannot be used twice.
- **New revision:** upload the new file; it stays Draft until the user approves it. The former revision becomes Superseded and stays in the history.
- A form already made keeps the revision it was made with.

### 15.4 Making a report in the TRAGS format
- **From a record:** open it, tap **Make form**, choose the format. **From Reports:** choose the report and period.
- The app fills the approved Excel or Word file itself, so logo, layout, header, footer and print settings stay as designed. Signatures and approvals stay blank.
- Before downloading, the app lists any field that has no value in the record. It never fills a gap by guessing.

### 15.5 How a redesigned format becomes fillable
In the Excel or Word file, type a field name in double brackets where the value goes, for example `{{report_no}}`, `{{won}}`, `{{description}}`. For a table, put the names once in the first row; the app repeats that row. On upload the app lists the names it recognises and those it does not, before approval.

Rules for the redesign:
1. Save as .xlsx or .docx, not .xls, .doc or a scan.
2. One format per file, one number per format.
3. File name: `F21 R9 Non Conformance Report.xlsx`.
4. The same header on every format: logo, title, format number, revision, date, page number.
5. Field names from the app's list only.

### 15.6 Format builder
For a new format, choose the title, the linked register, the fields and the signature boxes. The app proposes the next free F number, places the standard TRAGS header, and produces a Draft Excel file. It becomes usable only after the user approves it.

### 15.7 Effect on the build order (section 10)
| Stage | Change |
|---|---|
| 1 | The preview also shows documents, format manager, format builder and reports |
| 2 | Adds **Make form** for the present F21, F257 and F271 |
| New, after stage 3 | Format manager with fillable formats; redesigned formats are added as they are ready |
| After that | Format builder |

### 15.8 Accepted when
- A redesigned format with field names can be uploaded, approved and filled from a record without programming.
- The filled file matches the approved format when compared side by side, except for the filled values.
- The index shows one Current revision per number and keeps all earlier ones.

### 15.9 Not included
Automatic approval, electronic signatures, and changing the content of the user's formats.

---

### 15.10 Built on 22-Dec-2026: format library and digital forms

- Pages: `/formats` (list of all 444 formats, search, filters, status, blank file, saved forms) and `/formats/<number>` (screen form in the TRAGS layout or as a list, save, download). Server: `/api/formats`, tables `format_status` and `format_records` (migration 8), rights of the module "documents".
- Source: the folder "Revised-Draft". `tools/formats/build.py` makes the pack in `public/import/formats` (closed without sign-in). After a format is corrected, run it again and publish. Uploading a corrected format in the app itself comes with the format manager (15.3).
- The download is the controlled file itself. Only the entries are written into it; signatures stay blank. While a format is a draft, the file name contains DRAFT. An approval belongs to one revision.
- 426 formats have a screen form. 18 have only a file, and F171 and F257 have no file because the PDFs are locked.
- 19 places cannot be filled by program (F156 8, F244 4, F271 3, F349 2, F260 2); the form names those that are not signatures.
- Checks: `npm run test:formats`; `fill-all.ts` with `check.py` (fills every place and reads it back); `draw-all.ts` (every field is on the screen form).
- A finding opens F21 or F271 filled from the register ("New digital form"). The earlier F21 R8, F257 and F271 downloads stay until the new formats are approved.

## 16. Added: the audit lifecycle in the app

**User's request (22-Dec-2026):** manage every audit activity in the app, step by step, using the audit lifecycle engine made with Claude; test it, remove its errors, then add it.

### 16.1 What the test showed
Tested on a copy. The engine on the PC was not changed.

| Area | Result |
|---|---|
| Engine's own tests | 29 of 29 pass, but they mostly check that a file is made, not that its content is right |
| Page layouts | Good. IAR-03-26 rebuilt with the same 8 pages, in the same order, close to the issued report |
| Order of the closeout package, earlier related findings, checklist bank (about 1,290 questions) | Good. To be kept |

Errors that must not be carried over:

| No. | Error | Proof |
|---|---|---|
| 1 | A pasted report is split wrongly. Headings, requirement lines and the totals table become findings | IAR-10-26: 39 OBS and 13 AFI made; the report itself states 22 and 5. IAR-14-26: 86 findings made; the text states 9 and 3 |
| 2 | Details go to the wrong field | IAR-10-26 printed "Correction Action" as the auditee. Meeting rows were listed as auditors |
| 3 | The same audit can be saved twice | IAR-01-26 is saved twice, once with other text inside its number |
| 4 | Text is lost without a warning | A long NCR loses its requirement on F21 and on Attachment-1. A 6th "why" is dropped. The evidence and requirement of an OBS never reach F271 |
| 5 | Unreadable print | A long verification text on F21 shrinks to size 5 |
| 6 | The closeout check misses faults | It passes a finding closed before the audit date, a report dated before the audit, an open AFI, and an NCR with no class, whys or verification |
| 7 | Any text is accepted as a date | "31-Feb-2026" and "To be confirmed" are accepted and printed |
| 8 | It has its own database | Nothing reaches the Audit Plan or the Finding Register |

The engine is a Windows program in Python and cannot run inside the app. Its layouts, wording rules, checklist bank and package order are rebuilt in the app. The PC program stays as it is until the app version is approved.

### 16.2 The steps in the app
One page per audit, opened from the Audit Plan row. A step bar shows where the audit stands.

| Step | You do | The app does | Output |
|---|---|---|---|
| 1 Plan | Add or open the audit | Gives the number, links WON, client, department | Audit Plan row |
| 2 Notify | Check date, team, agenda, criteria | Fills from the plan and the last similar audit | Audit notification, attendance sheet |
| 3 Checklist | Choose the questions | Brings earlier findings of the same department, project or auditee, open ones first | Audit checklist |
| 4 Conduct | Enter results and photos on the phone | Turns a "not in line" result into a draft finding | Results saved |
| 5 Findings and report | Check the wording, approve the text | Numbers the findings, drafts the summary, counts from the register | Audit report, finding log |
| 6 Disposition | Enter or upload the reply | Fills F271 for OBS and F21 for NCR, with Attachment-1 when needed | Forms, Word and PDF |
| 7 Close out | Upload signed copies and evidence | Checks everything, then joins the package | Closeout package, one PDF |
| 8 Follow up | Check effectiveness | Reminds on the due date; feeds the next audit's checklist | Follow-up record |

### 16.3 Rules
- **One set of records.** Audits and findings live in the two registers only. The lifecycle adds agenda, checklist, team and files to the same audit.
- **Paste never saves by itself.** The app shows each line and where it wants to put it. The user confirms. If the text states totals (for example 22 OBS), the app compares and stops when they differ.
- **Nothing is lost.** Text that does not fit a box goes in full to Attachment-1, with the evidence, requirement and every "why". Smallest print size is 7.
- **Dates are real dates.** Order is checked: plan, audit, report, reply, closure.
- **A step is complete only without red items.** Amber items can be accepted with a written reason, which is kept.
- **Numbers follow the present register style:** OBS-1 and AFI-1 restart in each report; TRAGS NCRs continue the yearly number (26/228, 26/229 ...); client numbers are typed as issued.
- **The app never approves, signs, dates or closes.** Signature boxes stay blank until a signed copy is uploaded.
- The AI only drafts. If it does not answer, the step continues by hand.

## 17. Added: the Monthly QA/QC Report

**User's request:** the November 2026 PowerPoint is the format needed every month, filled from the app. It has 10 slides; its notes name nine source registers.

### 17.1 How it works each month
1. **Open** Reports, Monthly QA/QC Report, and choose the month. The draft is ready from the 1st.
2. **Check list.** The app shows each source register, its last entry date, and what is missing.
3. **Preview** the 10 slides on screen. Tap any figure to see the records behind it.
4. **Add** the lines only a person can write: key outcomes, highlights, watch-points. The app proposes them from the records.
5. **Issue.** The app saves the figures, the cut-off date and the file. An issued report never changes.
6. **Download** as PowerPoint in the same design, or PDF. Text and shapes stay editable.

If a register has no data for the month, the slide says so, as the November report does ("Data period: October 2026").

### 17.2 November figures checked against the registers
Checked on 22-Dec-2026 with the Excel copies on this PC.

| Slide | Report (cut-off 6-Dec) | Registers now | Reason |
|---|---|---|---|
| Audits planned / conducted | 17 / 10 | 14 / 12 | Plan dates were moved and results added after the cut-off |
| Audit findings | 11 (6 OBS, 5 AFI) | 11 | Same |
| Total findings | 28 | 29 | One NCR (NCR-001/26, 17-Nov) was added later |
| Findings closed | 9 | 11 | Closed later |
| Training held / people | 4 of 11 / 65 | 8 of 10 / 93 | Entries added later |
| RFI, Jan to Jul | 5,155 | 5,154 to 5,157 | Same; 2 rows have no date |
| Welding, October joints / RT | 2,269 / 842 | 2,269 / 842 | Same |
| Welding, October rejected joints / films | 5 / 11, rate 0.59% | **8 / 14, rate 0.95%** | Register has 3 more rejected joints. Please check |
| Customer feedback, year | 17 | 17 in the 1-Dec copy, 11 in the server copy | Server copy is old |
| NFI, November | 8 | 0; last entry September | Server copy is old |
| Awards, November | 14 nominated, 5 awarded | 0; last entry September | Server copy is old; register not in the sync |
| Lessons, November | Tank 5408F coating; customs clearance | Two others: ASR radiography; intercoat adhesion | The two in the report are not in the register for November |

Two conclusions:
- **The report must be frozen at its cut-off.** Registers keep changing. The app stores the issued figures and lists what changed since.
- **The month's plan must be saved on the 1st.** Otherwise a moved audit disappears from "planned" and the completion rate looks better than it was.

### 17.3 Rules for the figures
| Figure | Rule |
|---|---|
| Planned | Held in the month, plus items of the plan (saved on the 1st, or added later) that are still open. As in the November report: 17 = 10 held + 7 deferred |
| Conducted | Actual date in the month, up to the cut-off |
| Audit findings / operational findings | Sub category Audit / all others |
| Closure rate | Findings issued in the month and closed by the cut-off, divided by all issued in the month |
| Trend | NCR and OBS issued, last 6 months |
| Joint repair rate | (Joints RT'd minus accepted) divided by joints RT'd |
| Linear repair rate | Repair length divided by circumference |
| RFI approved | Approved and approved with comments, divided by all |
| Year to date | 1-Jan to the end of the month |

These give the same results as the November report where the data is the same.

### 17.4 Changing the report later
- The design is a PowerPoint file kept in the format manager. Change it in PowerPoint, upload it, compare, approve. No programming.
- Each value in the file has a name, for example `audits.planned`. The app lists any name it does not know before approval.
- In Set-up: cut-off day, slides on or off, targets, department names.

## 18. Added: syncing with the registers

### 18.1 One direction for each register
| State | Master | Direction |
|---|---|---|
| Not moved yet | Excel on the server | Excel to app, daily (RFI and Welding monthly) |
| Moved | App | App to Excel: the app's TRAGS-format file is saved to the server daily |

Never both at once. The sync refuses a register that has moved.

### 18.2 Problems found on 22-Dec-2026
| Problem | Effect | Correction |
|---|---|---|
| The free database limit (5 million rows read a day) was reached. It also happened on 29-Nov | The website cannot open signed-in pages until 03:00 Qatar time, and the 13:00 sync failed | Send only the changed rows. Measure use every day and warn at 60%. Move to the paid plan before the app becomes the master |
| Four registers on the server are older than the copies used for the report: Customer Feedback, Welding, Inspection Log, Trade Award | The website and report miss November data | The user saves the latest files on the server. The sync shows the last entry date of each register |
| The daily copy replaces a newer file on the PC with an older one from the server | The 1-Dec Customer Feedback file was replaced this way | Keep the newer file and show a warning |
| Trade Award Register is not in the sync | Slide 9 cannot be filled | Add it |

### 18.3 Sync page in the app
One line per register: master, last file, last upload, last entry date, rows, and status in words: Up to date, No new entries since (date), Newer copy on the PC, Failed, Moved to the app. A button on the PC runs the sync at once. Problems also show on Home.

## 19. Added: Set-up, for later changes without programming
One Set-up page for the administrator:

| Part | Can be changed |
|---|---|
| Formats | Upload, compare, approve a new revision (section 15) |
| Reports | Slides, targets, cut-off day, PowerPoint design |
| Lists | Departments, locations, categories, clients, auditors |
| Registers | Column names the sync accepts, compulsory fields, daily or monthly |
| Audit | Checklist questions, agenda texts, closeout checks (red or amber) |
| Requests | A note for a change that needs programming, with a screenshot |

Every change is a draft first, shows old and new, is approved by the user, and can be taken back. Past reports and forms keep the version they were made with.

## 20. Build order (replaces section 10)

How the parts connect: **enter a record, the register updates, dashboards update, audits use it, the monthly report uses it, management decides, new actions are entered.** The website and the app are the same system with one database, so a change shows in both.

| Stage | Result | User's check |
|---|---|---|
| 1 Preview | Done and approved | - |
| 2 **Data and monthly report** | Sync repaired, sync page, monthly report in the November format | Compare with a report made by hand. Aim: the December 2026 report |
| 3 Installable app | Icon on phone and PC, fingerprint sign-in, short forms for Finding and Audit, Make form | Try on a test copy |
| 4 Findings and Audit Plan move to the app | App is the master for these two; Excel becomes an export | Approve the comparison list |
| 5 Audit steps 1 to 4 | Plan, notify, checklist, conduct | Run one real audit beside the present way |
| 6 Audit steps 5 to 8 | Report, disposition, closeout, follow up | Rebuild IAR-24-26 and IAR-03-26 and compare page by page |
| 7 Format manager and builder | New ISO 4 formats usable | Upload one redesigned format |
| 8 Agent and daily alert | Drafts records; 07:00 alert | Try with real examples |
| 9 Remaining registers | One at a time | Approve each move |

For every stage: build on a separate copy; test (figures against Excel, forms against the originals, phone and PC, wrong entries); the user tries it; backup; publish; check the live site; keep the way back ready. Nothing is published without the user's approval.

**Why the report comes first:** it is needed every month, it only reads data, and it forces the sync to be right before the app becomes the master.

### 20.1 Decisions needed
| No. | Question | Recommendation |
|---|---|---|
| 1 | Paid Cloudflare plan, from US$5 a month? It removes the daily stop | Yes, before stage 4 at the latest. The user does the payment |
| 2 | Save the latest Customer Feedback, Welding, Inspection Log and Trade Award files on the server? | Yes, before stage 2 is checked |
| 3 | Does the Looker Studio report read the Excel registers? | Needed before stage 4 |
| 4 | Should an audit close by itself when all its findings are closed? | The app asks first. Needed before stage 4 |
