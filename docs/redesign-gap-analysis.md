# Revision 2 gap analysis (19-Dec-2026)

This compares the previous platform (React pages, commit 7deb151) with revision 2 (`public/qms`, live since 19-Dec-2026).
Rule from the QA/QC Coordinator: every element and all content of the previous site stays, in the revision 2 style, reorganized into hubs.

## A. Pages that still opened in the previous design

These pages kept the old sidebar, top bar, colours and tiles, so moving to them felt like another website.

| Page | Address | Hub in revision 2 | Action |
|---|---|---|---|
| Every register (about 30: Findings, Audit plan, NFI, RFI, Weld repair, Welders, Training, Feedback, Lessons, Risk, Opportunity, ITT, MRM, MRA, INI, QAM, NWS, EVT, AWD, SPJ, PPL, PCR, CRT, ASM, SRC and others) | `/r/<code>` | Hub of the register | Revision 2 shell |
| Review queue | `/review` | Audit & Findings | Revision 2 shell |
| Upload center | `/ingest` | Registers & tools | Revision 2 shell |
| Quick-raise QR posters | `/qr` | Registers & tools | Revision 2 shell |
| Document library, Certificates & expiry | `/documents` | QMS Documents & Plans | Revision 2 shell |
| Plans & objectives (sign-off) | `/plans` | QMS Documents & Plans | Revision 2 shell |
| Training library | `/library` | People & Training | Revision 2 shell |
| Reports & exports (monthly report, register exports) | `/reports` | Reports & Forms | Revision 2 shell |
| Insights & patterns | `/insights` | Outputs | Revision 2 shell |
| Quality initiatives & department records | `/initiatives` | Quality Culture | Revision 2 shell |
| Admin panel, Change password | `/admin`, `/password` | Registers & tools | Revision 2 shell |

"Revision 2 shell" means one menu shared by both parts of the platform (`public/qms/menu.js`), the same sidebar, top bar and gradient hub header, the revision 2 colours, fonts, cards, tiles and tables.

## B. Content of the previous dashboards missing from revision 2

| Previous page | Element | Revision 2 before | Action |
|---|---|---|---|
| Home | Pending and overdue tiles: audits overdue, open findings, findings over 90 days, raised awaiting review, trainings pending, MRM actions overdue, certificates expiring | Missing | Added to Command centre |
| Home | Quick actions: Upload, New NCR, New Observation, Monthly report, Export a register | Missing | Added to Command centre |
| Home | Pending actions list; upcoming events and certificate expiries | Audits and findings only | Added to Command centre |
| Master dashboard · Findings | Findings by client (total vs open) | Filter only | Added to Findings |
| Master dashboard · Findings | Issue categories (recurring themes) | Missing | Added to Findings |
| Master dashboard · Overview | Open findings by actionee | All findings by actionee | Added "open" view |
| Customer feedback | Complaints and open items | Missing | Added |
| Source inspection | Location-wise summary; open NFIs list | Missing | Added |
| Training | Pending trainings (plan date passed); trainer summary | Missing | Added |
| Trade awards | Nominations by site; by craft | Missing | Added |
| People hub | Headcount by designation; staff without a recorded line manager | Missing | Added |
| QMS Performance Monitoring | Winner nomination; announcement | Missing | Added to Quality Performer |
| Projects & work orders | WONs used in registers but missing from the Work Order master | Missing | Added |
| Hubs · Quality culture | Achievements & initiatives, special jobs, upcoming quality events | Missing | Reached through Quality initiatives (shell) and registers |
| Photo library | Add photos | View only | Link to upload added |

## C. Bugs found

| Where | Bug | Fix |
|---|---|---|
| Command centre | Greeting always said "Muhammed" | Uses the signed-in user's name |
| Registers sidebar | "Ask QA/QC AI" button covered the last table rows | Page keeps space for the button; button shrinks while scrolling |
| Revision 2 | No AI search button | Floating QA/QC search button added, same assistant as the registers |
| Registers sidebar | Labels cut off ("Customer Feedbac...", "Weld Repair Monit...") | Shorter labels in the shared menu |
| Registers sidebar | "Source Inspection" (empty SRC register) next to the NFI register | Kept, labelled as the inspection log |

## Status, 19-Dec-2026
- A: every register and working page now opens inside the revision 2 shell (shared menu `public/qms/menu.js`, sidebar with register counts, top search, hub banner). A page that fails to render shows a message inside the shell instead of a blank screen.
- B: all listed cards added to the revision 2 dashboards. Cards marked as live load from the stats API after the page draws (`live()` in `pages.js`).
- C: greeting uses the signed-in name; Ask QA/QC button added to revision 2, shrinks while scrolling, and pages keep 120 px of bottom space so the last rows stay visible; sidebar labels wrap; SRC sits with the inspection registers.

## 23-Dec-2026: stage 3 (`b0817db`) compared with the design of 22 December (`325ea39`)

The owner prefers the design and arrangement of 22 December and wants every element of both versions. All 88 pages of both versions were opened on the same data and compared element by element (headings, tiles, buttons, tabs, columns, filters), at 1440 px and on a phone.

| # | Gap found in stage 3 | Now |
|---|---|---|
| 1 | Menu groups Overview, Hubs, Projects, Outputs, Tools replaced by six others; Registers near the bottom; Reports, Registers, Ask the QMS and Upload & Admin below the visible screen | Menu exactly as on 22 December. Tasks, Quality calendar and PDCA stand under Command centre |
| 2 | Risk & opportunity, Welder performance card and Welder dashboard moved to other hubs | Back in QMS Documents & Plans and Inspection & Welding. The addresses of the morning lead there |
| 3 | Registers RSK, OPP, WLD, WQT, DOS, SIN moved to other groups | Back in their groups |
| 4 | Home tiles "Findings over 90 days" and "Trainings pending" replaced | Both back; "Findings overdue" (90 days or target date) stays as an additional tile |
| 5 | New record: 38 of 45 finding fields hidden under "More details" | All fields open. "Short form" is a choice at the top and is remembered on the device |
| 6 | New finding: F271, Observation form, NCR form and "Next #" missing; "Next #" also missing in a saved finding | Back. "Next #" gives the number that saving would give |
| 7 | "QC Monthly Report" renamed and in second place | First tab with its name; the PowerPoint report is the second tab |
| 8 | Admin: list "All files in the last run" missing | Back, with the link to Register sync |
| 9 | Phone: no Ask AI button | Back, above the bar |
| 10 | Tasks, PDCA, Quality calendar, References without a link, Formats and Register sync in a plain style | Drawn with the parts of the dashboards: hub header, filter bar, colour tiles, cards, lists, ring and heat table (`src/components/Rich.tsx`) |
| 11 | Track filter of the registers as a separate row of pills | Joined buttons beside the search fields |

Kept from stage 3: automatic finding numbers, Save and add another, photos, audit look-up, unsaved warning, links, track and PDCA line, new digital form, formats, register sync, PowerPoint report, passkeys, installable app, phone bar.

Guarded by `tools/base/menu.test.ts`: menu, hubs, dashboards, registers, tiles, titles and every fixed text of the working pages of 22 December must stay in the code.

Independent code review, 23-Dec-2026 (9 points, all corrected): "Next #" shows the number and saving gives the free one, so two entries never share a number; a stand-alone NCR always gets its report number; text typed while the number loads is kept; a number of the wrong series is taken back when category, report or year change; the current page stays marked when the address holds a month, filter or tab; fixed dates are no longer counted as "Passed, not done"; a year that cannot be loaded shows an error, not zeros; the search offers each page once and only with its right; the monthly update in the calendar opens the PowerPoint report.

## 23-Dec-2026: documents, forms and links

Rule from the owner: a document or form opens itself, never a page about something else. All graphs, charts and scorecards stay as they are; new things stand beside them.

| Fault | Now |
|---|---|
| Procedures & forms: the manual and each procedure opened a dashboard | `/doc/<number>` shows the stored document in the page, with revision, neighbours, formats of the procedure; the dashboard has its own button (`QMENU.RELATED`) |
| Controlled forms opened the page of sample sheets; its buttons opened the monthly report | F21, F271 and F257 open in the format library; "Fill and download" takes the chosen record along |
| Format library not visible on Procedures & forms | Card with search, kinds and all 444 formats |
| Document library: Level 4 rows had no way to the format; formats without a screen form gave an error | "View" opens the format; those formats show their file or offer it for download |
| Search: a procedure or form opened a dashboard | Opens the document or format; all formats can be found |
| Work order page empty although records exist (PO review, welder qualification) | Card "Records by register" with a link to each register |
| Document library: header and list showed different tabs | The tab stands in the address |

Checked: 98 pages, 4,125 links, 200 linked records, 44 stored files and 444 formats opened. 82 pages compared with 22 December: 101 graphs in both, no card or scorecard missing. Second independent review: 18 points confirmed, 17 corrected. Left as it is: white text on the light end of the tiles, because the owner keeps the scorecards. Guarded by `tools/base/documents.test.ts`.

Not in the platform: files of the 126 Level 3 documents, the workbooks "1. Electrical ITR" and "2. Instrument ITR", QSP-26.

Third independent review, 23-Dec-2026 (16 points, all corrected): Back after "next document" shows the document its heading names; without the right to the documents the page leads to the dashboards; one search rule for formats (`QMENU.formatHit`: F03, F-21, format 21, QSP 7, hydrotest); controlled forms name the revision that opens (F21 R9 draft) with the issued one beside it; documents without a usable number open by id and show their name; the search puts the procedure before its blank formats; downloads carry the name of the library; an internal NCR always keeps its own number as report number; an external NCR with the number of its report counts in its audit again; upload rows sent twice are stored once and failed rows stay for a new try; the note "number missing" goes when the number is given; a corrected report number gets a fitting finding number.
