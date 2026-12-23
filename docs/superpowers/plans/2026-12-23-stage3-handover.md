# Stage 3 "Base": handover, 23-Dec-2026

Live since 23-Dec 06:39 (`b0817db`, approved by the owner). Before it: `2d23537` (stage 2 and format library, 23-Dec 03:01).

## New
Tasks, Quality calendar, PDCA, References without a link; links and track on each record; new menu groups; short entry forms, "+ Add", phone bar; installable app; sign-in with fingerprint or Face ID.

## Changes a user notices on the home page
- A training counts as late from the day after its planned date.
- AFI findings count with the overdue findings.
- Overdue MRM actions are shown.

## Rules decided while building
- NCR numbers run on over the years (26/242, then 27/243). Only internal NCRs count. A number is never issued twice, also not after a record is deleted.
- An own password change removes the registered fingerprint devices.
- "+ Add" shows nothing until the setting `app_master` names a register. That happens in stage 4, when the register leaves the daily sync.
- The app shortcut "Add finding" is left out for the same reason; the shortcuts are Tasks and Quality calendar.

## Checks
- Tests: base 115, sync 76, report 71, formats 59; type check and build without error.
- 96 pages at 390, 768, 1280 and 1920 px: no script error, no sideways scroll.
- 30 page answers equal to the released version, also after 4 sets of equal changes; only the new overdue figures of the home page differ.
- Rows read after one edit: 131,900 (finding), 63,600 (audit). Limit set in the plan: 150,000.
- Independent review: 21 faults confirmed, all corrected.

## Not checked
- On a real phone: installing, fingerprint, camera. Tested with a virtual fingerprint reader in Edge only.
- CPU time on Cloudflare. The sign-in library loads at start-up, not within a request.

## Before the first user with a project list (`users.wons`)
The older dashboard routes do not use the project list yet. Give nobody a list until they do.

## Release (done 23-Dec)
Push `redesign-v2` to `main`; migrations 10 and 11 run by themselves; check public pages, sign-in, Tasks. Way back: push `2d23537` again; the new tables may stay.
