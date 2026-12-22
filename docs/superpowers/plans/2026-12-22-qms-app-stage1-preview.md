# QMS App Stage 1: Clickable Preview Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** A clickable phone and PC preview of the QMS app, so the user can approve the look and the steps before any app code is written.

**Architecture:** One self-contained HTML page in `13 Redesign Preview/app-preview/`, using the live site's menu file, icons and style values. Sample records only, kept in the page and lost on reload. It is throwaway: nothing in it is reused without approval.

**Tech Stack:** HTML, CSS, plain JavaScript.

**Spec:** `docs/superpowers/specs/2026-12-22-qms-app-design.md`

## Global Constraints
- No live data, no client names, no change to the website, database or Excel sync.
- Same colours, fonts, logo plate, cards and hub banners as `public/qms/style.css`.
- All 13 menu areas and 34 registers reachable.
- The agent never saves, approves, signs or closes by itself.
- Text at least 13 px, touch targets at least 44 px, no sideways page scroll at 360 px.

## Review Focus
1. Save pressed with required fields empty: fields named, nothing saved.
2. Same report no. and finding no. entered twice: refused with the reason.
3. Text with `<` or quotes in a description: shown as typed.
4. Agent message it does not understand: says so and offers examples.
5. New format using a number already in use: refused.

## Tasks
- [ ] **1. Page frame:** sidebar (PC), bottom bar (phone), top search, Phone / PC switch. Check: both layouts at 360, 390, 768, 1280 px without overflow.
- [ ] **2. Home, registers, record page:** KPI cards, action list, 34 registers, findings list, record details. Check: every menu item opens a page.
- [ ] **3. Entry forms:** Finding, Audit, Feedback, Training, NFI per spec section 5. Check: Review Focus 1, 2, 3.
- [ ] **4. Agent:** draft card from text with unsure values in red; answers counted from the sample records. Check: Review Focus 4; record count unchanged until Save.
- [ ] **5. Documents and formats:** four levels, revisions, new revision, approve, make form, builder. Check: Review Focus 5; approving R9 turns R8 to Superseded.
- [ ] **6. Reports, alert, sign-in screens.** Check: every report opens a page in the TRAGS layout.
- [ ] **7. Browser test at phone and PC size, then share as a private page.**

Later stages each get their own plan after the user approves the preview.
