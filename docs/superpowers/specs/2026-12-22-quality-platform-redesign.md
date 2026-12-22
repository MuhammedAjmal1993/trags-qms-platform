# TRAGS Quality Platform: Redesign Proposal

22-Dec-2026. **Approved by the user on 22-Dec-2026** with the recommendations of section 11. Still open: the PQP approver (needed in stage 7).

It extends the approved app design (`2026-12-22-qms-app-design.md`). That design stays valid; section 12 here replaces its build order.

**Read for this proposal:** the web application, about 60 TRAGS skills, the audit programs, Quality Manual, the QSPs, policy, objectives, plans, MRM 26/02, monthly reports, dashboards, two approved PQPs, a real ITP and the registers. Limits are in section 14.

## 1. In short

- Your brief has 26 requirements. In the application, **18 are partly there, 7 are missing and 1 (ASME) is for later**. None is fully complete. The 7: PQP maker, QSP maker, ITP maker, project plans and KPIs, new project set-up, daily welding, newsletter.
- The application is strong in **registers and dashboards**. It is weak in **workflow** (who does the next step, by when) and in **links** (most links between records are typed text).
- Many fixed formats already exist in practice. Approved PQPs share one index, most QSPs share one index, and the MRM has a fixed agenda. The makers can start from these.
- I recommend one platform with **two tracks** (Corporate QMS and Project), **one PDCA rule** and **real links** between records.
- Your documents contradict each other in several places. Eight of these points block the design and need your decision first (section 11).

## 2. Ways considered

| Way | For | Against |
|---|---|---|
| **A. Extend the present application (recommended)** | One database, one sign-in, all history kept, step by step | Needs care so that daily work is not disturbed |
| B. Separate applications for QMS and projects | Clear separation | Double data. A finding, risk or lesson must be typed twice. This is today's problem |
| C. Move to a bought QMS software | Ready workflows | Yearly cost per user, TRAGS formats must be rebuilt, history must be moved |

## 3. Where we stand

| Requirement | State | Exists today | To build |
|---|---|---|---|
| Two tracks, QMS and Project | Partly | Field QMS / PROJECT in Audit, Finding, Training and Feedback | Track on every record, with own plans, targets, people |
| PDCA mandatory | Partly | Records for all four steps | Step on each record, rules between steps |
| Everything linked | Partly | Finding to audit, all records of one WON | Real links instead of typed references |
| App, exe, skills together | Partly | One database, daily register sync | Role of each one (section 9), connection to skills |
| PQP and project procedure maker | Missing | Approved PQPs with one common index | Maker and skill |
| QSP maker | Missing | Fixed index used by most QSPs | Maker and skill |
| ITP preparation | Missing | Rules in QSP-14, real ITPs | Maker, activity library, link to RFI and NFI |
| Manual, QSP, policy revisions | Partly | Document library with revisions | Review and approval steps, due dates |
| Yearly corporate plans | Partly | Objectives with sign-off, audit and training plan | Surveillance plan with topics from findings |
| Project plans and KPIs | Missing | One project team keeps own plans in files | Project plans, KPI set, project access |
| Execution and follow-up | Partly | Planned and actual dates, overdue lists | Reminders, training effectiveness, library links |
| DNV audits and certificates | Partly | Certificate list with costs | 3-year cycle, real dates, findings, cost trend |
| ISO 9001:2026 transition | Partly | List with 7 items | Clause plan linked to documents, training, audits |
| New project award and set-up | Missing | Work order list, standard 10-part folder | Set-up checklist that creates the project QMS |
| Weekly and monthly progress reports | Partly | Project health from findings, welding, RFI | Report input, planned against actual |
| Daily welding | Missing | Weekly rows per welder | Daily entry, scope and balance |
| ASME | Later | ASME list, separate expert program | Last phase |
| Audit dispositions | Partly | F21 and F271 forms, separate audit engine | Eight audit steps in the application |
| Dispositions outside audits | Partly | All findings in one register | Own section, own steps for NCR and observation |
| CAPA and effectiveness | Partly | Fields for action and effectiveness | Mandatory check, reminder, reopening |
| Risks, opportunities, lessons | Partly | Three lists | Yearly review, flags, links to findings |
| Monthly quality update | Partly | 10-slide report built, going live now | Slides for the management meeting |
| Two MRMs a year | Partly | MRM and action lists | Input collection, slides, minutes, action follow-up |
| Newsletter | Missing | News, events, photo lists | Inbox, consent, issue builder |
| One set of dashboards | Partly | 10 dashboards on one database | Dashboards for the new modules |
| Missing activities | Partly | Several are already lists | Section 10 |

## 4. Two tracks

Each record belongs to one track. **Corrected after approval:** the track comes from the column Primary Category (QMS / PROJECT) of the register, not from the WON. In the present data, 182 QMS audits and 218 QMS findings carry a project WON, because a QMS audit can take place at a project. Only where a register has no such column does the WON decide (1010010 = corporate). Where neither exists, the record shows "Track not set"; nothing is guessed.

| | Corporate QMS | Project |
|---|---|---|
| Based on | Quality Manual, QSPs, ISO 9001 | Contract, PQP, ITP, client requirements |
| Period | Calendar year | Award to handover and warranty |
| Plans | Yearly audit, training, surveillance, objectives | Per project audit, training, surveillance, KPIs |
| Managed by | QA/QC department | Project quality team, seen by QA/QC |
| Targets, examples | Weld repair 1.5 %, RFI rejection 2 % | From the PQP, for example 3 % and 5 % |
| Findings go to | Process owner | Project team, client copy where the contract asks |
| Risks and lessons | Company risk register | Project risks; serious ones are raised to the company register |
| Review | MRM, twice a year | Project quality review, every six months |
| Reported in | MRM, monthly update | Project report, summed up in the monthly update |

A project user sees and edits only their own project. For now you are the only user. The access rule is built from the start, so that project teams can be added later without a rebuild.

**One picture above both:** every dashboard can show Corporate, Project or both, and always names the basis of a figure (weld repair by films, joints or linear metres).

## 5. PDCA as a rule

| Step | Examples | Rule the application enforces |
|---|---|---|
| **Plan** | Objective, risk, audit plan, PQP, ITP | Has an owner, a date and a target |
| **Do** | Training, inspection, welding, audit conducted | Has an actual date and evidence |
| **Check** | Finding, KPI result, feedback, review | A result below target needs a reason |
| **Act** | Corrective action, lesson, improvement, revised procedure | Has an effectiveness result before closing |

- An NCR cannot be closed without a root cause, a completed action and an effectiveness result.
- A repeated finding (same process and category within 12 months) proposes a risk review and a surveillance topic.
- A closed NCR asks: lesson learned? procedure to revise? training needed? "No" with a reason is a valid answer.
- Improvement projects (Formats 64, 65, 66) get their own page with result before and after.
- The PDCA page shows open items for each step, for each process and project.

The application asks and blocks. **It never approves, signs or closes by itself.**

## 6. How everything connects

```
 Award ──► Project set-up ──► PQP ──► ITP ──► RFI / NFI / Welding ──► Dossier ──► Close-out
              │                │                    │                                │
              ▼                ▼                    ▼                                ▼
        Project plans      Project KPIs         Findings ◄── Audits, surveillance,  Lessons
              ▲                ▲                 │   ▲       client, DNV, feedback    │
              │                │                 ▼   │                               │
 Objectives ──┴── Yearly plans ┴── MRM ◄── CAPA + effectiveness ──► Risks ◄──────────┘
     ▲                              │             │
     └──────── new targets ◄────────┴──► actions  └──► Procedure revision, training, alert, newsletter
```

A link is chosen from a list, not typed. From each record you can see "comes from" and "leads to". Existing typed references are kept, and matched only where the number is exact. The others go on a list for you.

## 7. The modules

Six areas in the menu instead of today's long list. Existing pages move into them; nothing is removed.

| Area | Contains |
|---|---|
| **1 Home** | My tasks, due and overdue, PDCA, quality calendar |
| **2 Corporate QMS** | Objectives, yearly plans, documents and policy, certificates and DNV, ISO 9001:2026, context, MRM |
| **3 Projects** | Award and set-up, PQP, ITP, project plans, KPIs, progress, inspection, welding, dossier |
| **4 Findings and improvement** | Audits, findings outside audits, CAPA, risks, opportunities, lessons, improvement projects |
| **5 People and culture** | Training, library, competence, welders, awards, events, newsletter |
| **6 Reports and formats** | Dashboards, monthly update, MRM pack, format library, sync |

### 7.1 Document makers

All three work the same way: choose, fill, draft, check, approve, issue. The fixed text comes from an approved template, the project data from the application, and the free text is drafted by the Claude skill. The draft shows what still needs your input. Nothing is invented.

| Maker | Starts from | Fixed index | Extra check |
|---|---|---|---|
| **PQP** | New project with scope or contract | The 15 sections of the approved PQPs (Introduction ... Attachments), with sections 5, 9, 10, 11 and 12 divided as in those PQPs | List: client requirement against PQP section |
| **Project procedure** | PQP procedure list | Purpose, Scope, Reference, Responsibilities, Definition, Procedure, Attachments | Matches PQP and contract |
| **QSP** | New need, review date or change | Cover, Summary of change, Contents, then 11 sections: Purpose, Scope, Responsibilities, RACI, Swimlane, References, Definitions, Procedure, Tables, Records, Attachments | Every changed clause named; formats exist; no withdrawn QSP cited |
| **ITP** | PQP and project activities | Item, process, characteristic, reference, responsibility, acceptance criteria, record, H / W / R / S for TRAGS, TPI, client | Each hold point leads to an RFI or NFI |

### 7.2 Documents and policy

- Draft, Review, Approved, Current, Superseded. Today a new upload is Current at once; this changes.
- Due dates: Quality Policy every 2 years (last 01-Jun-2026, next by 01-Jun-2028), QSPs every 3 years (QSP-02).
- A revision lists which formats, training and other QSPs it touches.

### 7.3 Plans

- **Surveillance plan with topics.** The application proposes topics from findings (most frequent, repeated, overdue, high risk). You give each topic to a project team and a month.
- **Certification cycle.** DNV certificates are valid to 23-Jun-2028. Surveillance dates, recertification, findings and costs stand on one time line, with a reminder at 180, 90 and 30 days.
- **ISO 9001:2026** is treated as a live transition: clause, gap, documents, action, owner, evidence.

### 7.4 Projects

- **New award:** enter client, contract, scope, dates. The application proposes the set-up list: kick-off (5 working days), PEP (2 weeks), PQP before mobilization, ITPs, project plans, KPIs, QA/QC people, 10-part folder. Air Liquide is the first real case.
- **Progress:** upload the weekly or monthly report. The application reads the figures into one common sheet; you confirm them. Financial pages are left out.
- **Health:** schedule, findings, repair rate, RFI rejection, overdue actions. Green, amber or red, always with the reason.
- **Daily welding:** one line per day, project and joint type: welded, visual, RT done, accepted, repaired. With the total scope per project, the balance is calculated. Your present weekly register stays the source for welder performance until the daily figures have proved correct.

### 7.5 Reviews and communication

- **Quality calendar:** monthly update on the second Thursday, half-year MRM in October (January to June), full-year MRM in March or April (previous year), World Quality Week, DNV visits.
- **MRM pack:** collects the inputs of the fixed agenda, builds the slides in your format, keeps the minutes, and carries open actions to the next meeting. Figures after the period are shown separately.
- **Newsletter inbox:** you upload or forward text and photos (WhatsApp export, e-mail, files). Each item has source, date and photo consent. The monthly issue is drafted for your approval. The application does not read your WhatsApp or e-mail by itself.

### 7.6 Risks, opportunities and lessons

- **Yearly review**, one for the company and one for each project: identify, score (impact x likelihood, QSP-03), mitigation, owner, date, score after mitigation.
- **Flags:** Critical and High risks are due every month. A flag also appears when mitigation is late, or when a new finding touches the same process.
- **Opportunities** have an owner, an action and a result, like risks.
- **Lessons learned** come from a finding, a feedback, a project event or the close-out. Each one names where it was applied: procedure, training, PQP or alert.
- A finding or CAPA can be linked to a risk with one click. In 2026 the risk reference is empty in all 409 finding rows, so old links are not invented.

### 7.7 Training and library

- Corporate and project training plans are separate, with planned and actual dates and evidence.
- Follow-up: feedback after the training, effectiveness check after 1 to 3 months (QSP-09), and a reminder when either is missing.
- The library keeps each topic with file, revision, owner and last use. The present list has about 109 topics, but no file link, revision or owner.

### 7.8 Dashboards

- The present 10 dashboards stay. New ones: objectives, risks and opportunities, CAPA effectiveness, certificates and costs, project progress, documents due, MRM actions.
- One list defines every figure once: source, formula, basis, target, owner, year and track. Dashboards, monthly update, MRM and newsletter all use this list.

## 8. Findings: one register, separate routes

All findings stay in one register, so totals stay right. The **source** decides the route.

| Source | Route | Forms | Closed when |
|---|---|---|---|
| Audit | Audit lifecycle, 8 steps | F21 for NCR, F271 for OBS | Evidence and effectiveness checked |
| Internal NCR outside audits | **NCR route:** hold and tag, correction, disposition (rework, repair, use as is, reject ...), root cause, action, effectiveness | F21, Log F24, F185 | Effectiveness proved |
| Observation outside audits | **Observation route:** class, one cause, correction, action, check | F271 | Action checked |
| Client NCR, CAR or observation | NCR or observation route, client number and format kept, client due date | Client form, F21 when needed | Client accepts in writing |
| DNV or other body | Own type: Major, Minor, Observation; due date from the body | Body's form | Body accepts |
| Customer complaint | Acknowledge, investigate, answer, close | F28 | Customer informed |

- Repair and Use As Is need the client's written concession (F55).
- "Evidence received" is an own status. It does not count as closed.
- AFI needs no disposition and is counted separately.

## 9. Application, exe, skills and expert projects

| Part | Role | Rule |
|---|---|---|
| **Web application** | The only place where records live. Installable on PC and phone | Master of all data |
| **Claude skills and expert projects** | Think and write: PQP, QSP, disposition text, MRM review, news, cross-check | Read data from the application, return a draft. No own registers |
| **TRAGS_Audit_Engine.exe** | Stays in use until the audit steps in the application give the same documents | Then retired |
| **Audit_Lifecycle_Engine.exe, TRAGS_Audit_Generator.exe** | Older; the Audit Engine covers the same work | Retire first, after your check |
| **TRAGS-ASME-Expert.exe** | Stays separate | Its own rule forbids mixing with other TRAGS data. Connection only in the last phase |
| **Excel registers** | Move to the application one by one | One master for each register, never two |

**Skills to clean up:** 11 versions of the finding entry skill, 4 for audit plan, 4 for training, 3 for the strict rules. One current version of each remains.

**New skills:** PQP and project procedure, QSP, ITP, MRM pack, newsletter, surveillance planner, progress report reader.

## 10. Activities missing in your brief

| Activity | Why it belongs here | Place |
|---|---|---|
| RFI and rejection rate | Company objective, 2 % | Projects |
| Source inspection, NFI, TPI | Daily QC work, project KPI | Projects |
| Purchase order quality review, supplier evaluation and audits | QSP-10; 2 supplier audits are a 2026 objective | Projects, Corporate |
| Calibration of measuring equipment | QSP-15, monthly review; no register found | Corporate |
| Material receiving, hold and quarantine | QSP-13, QSP-21 | Projects |
| Concessions, technical queries, deviations | Needed to close Repair and Use As Is | Findings |
| Client Standing Instructions | Need distribution and proof | Projects |
| Quality Walk About, monthly quality surveillance | QSP-14, content of the surveillance plan | Projects |
| Welder qualification and continuity | An expired welder must not weld | People |
| Competence matrix, auditor qualification | QSP-09, required for audits | People |
| Customer surveys and complaints | QSP-20, with time limits | Corporate |
| Context, interested parties, climate | MRM input, ISO 9001:2026 | Corporate |
| Management of change | Stronger in ISO 9001:2026; QSP-27 is a draft | Corporate |
| MRM action follow-up | Now only in Word files | Corporate |
| Final dossier and close-out | Objective: within 30 days, 95 % | Projects |
| QA/QC manpower | Three slides each month | People |
| Awards and quality events | Fixed rules, newsletter content | People |
| Other certificates (14001, 45001, 17025, 22000, ASME) | Same expiry and cost tracking | Corporate |
| Project quality review every six months | Required by the PQP | Projects |

## 11. Decisions needed

My recommendation is used if you agree. The rule should then also be corrected in the document.

| No. | Contradiction | Recommendation |
|---|---|---|
| 1 | **ISO 9001:2026:** the brief says not finalized. DNV states it was published on 16-Sep-2026 and 2015 certificates end after 30-Sep-2029. The MRM slides say 30-Aug-2029 | Treat as published. Correct the MRM date. Ask DNV for the date of your transition audit |
| 2 | **NCR times:** F21 says 2 and 7 days, QSP-07 14 and 90 days, QSP-21 14 or 30 days | QSP-07 for audits, QSP-21 for all others; correct F21 |
| 3 | **NCR closure:** QM-01 and QSP-07 ask for effectiveness first, QSP-21 does not | Effectiveness first, always |
| 4 | **Weld repair and RFI targets** differ between objectives, dashboard and PQP; three ways to calculate the repair rate | Corporate target from the objectives, project target from the PQP, films as the main basis, basis always shown |
| 5 | **PQP approver** differs in QSP-02, QSP-04 and QM-01 | You name one position |
| 6 | **Full-year MRM:** the brief says March/April, the last MRM plans February 2027. October to April is also longer than the six months in QM-01 | March |
| 7 | **2-year policy review** is practice, but written nowhere | Keep it, add it to QSP-02 |
| 8 | **Training master:** QSP-09 names HR 360, your brief the quality application | HR 360 for all staff, the application for QMS and project quality training |

**Smaller contradictions, to settle when their module is built:** complaint acknowledgement (24 hours or 2 working days), audit frequency (twice a year for each element or by risk), record retention times, MRM chair, QSP approver, three risk rating methods, minor deviation as OBS or NCR, copy of internal NCRs to the client, two signed versions of the 2026 objectives.

**Also open from before:** paid Cloudflare plan (from US$5 a month). In tests, the new version reads 6 to 13 times fewer rows after each change, so the free plan should last longer. For daily work by several users I still recommend the paid plan.

## 12. Build order

Each stage is usable by itself, tested on a copy, checked by you, then published.

| Stage | Result | Your check |
|---|---|---|
| **2** (now) | Formats, monthly report, register sync, fewer database reads | Use it for the December report |
| **3 Base** | Installable app, track on every record, real links, PDCA steps, task list, quality calendar, new menu | A clickable preview first |
| **4 Findings and CAPA** | Findings and Audit Plan move to the application; NCR, observation, client and DNV routes; effectiveness check | Ten real findings, one of each kind |
| **5 Audit lifecycle** | Eight audit steps; exe retired after comparison | Rebuild two finished audits and compare |
| **6 Projects** | Award and set-up, project plans, KPIs, progress reports, health | Air Liquide as the first project |
| **7 Makers** | PQP first, then ITP, project procedure, QSP | A PQP for a real project against an approved one |
| **8 Corporate cycle** | Surveillance planner, certification cycle, ISO 9001:2026, policy and QSP review, risk review, MRM pack | March MRM from the application |
| **9 Inspection and welding** | Daily welding with balance, RFI, NFI, calibration, supplier evaluation | One week beside the present registers |
| **10 Culture** | Newsletter, training library, competence, awards | One newsletter issue |
| **11 ASME** | Only after all others | Separate decision |

The MRM pack may be needed before stage 8 is reached. If you want it for the full-year MRM, I move it forward, directly after stage 4.

## 13. Accepted when

1. Each requirement in section 3 has a page, a workflow and a tested example.
2. From any NCR you can reach its audit or source, action, effectiveness, risk, lesson and report.
3. Corporate and project figures are never mixed without a label.
4. Every generated document is compared with an approved original.
5. No record can be closed against the rules of section 5.
6. Figures equal the registers on the day a register moves.

## 14. Limits of this review

- Not opened: scanned objectives (no readable text), flowcharts that are pictures, the QSP-25 text (no file), and the separate Claude expert projects. Only the installed skills were read.
- Your Cross-Document Review Register (134 open points) was not opened. It may contain more contradictions.
- No Air Liquide contract or project folder was found, only a visit photo. Please add the award documents to a project folder.
- No current corporate surveillance plan was found; the last one is from 2025.
- QSP-26 is in the folder as Rev 1, but listed as under preparation. The makers will not use it until this is clear.
- Some data must be corrected before it can be used for reminders. Example: the certificate tracker shows ISO 22000 until 17-Oct-2026, the certificate itself 16-Oct-2027.
