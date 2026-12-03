# PRD — JM Diagnostic Centre Management System

## Original Problem Statement
> Build me Full stack App for this google sheet — https://docs.google.com/spreadsheets/d/1_DQqHQjQj3CglBBWiooWXQMVVmsMfkulPTK6FQFIilU/edit  
> "I have shared the script for that sheet as well" (Google Apps Script for automation).

Convert the JM Diagnostic Centre's spreadsheet + Apps Script workflow into a full-stack web app that clinic staff can use daily to register patient visits, bill tests, generate WhatsApp reminders, produce PDF receipts & ECG reports, track pending payments, ANC follow-ups, and monthly RC (revenue commission) for referring doctors.

## User Choices (from ask_human)
1. Scope: **Everything** (Patient CRUD + Tests + Receipts + WhatsApp + ECG + ANC + RC + Test Master)
2. Auth: **None** (open access for now)
3. PDF: **Generate downloadable PDF in-app** (ReportLab backend)
4. Data: **Seed** test rate master + referring doctors on startup
5. Theme: **Clean clinical** (Slate + Cerulean, avoiding teal green per design guidelines)

## Architecture
- **Backend**: FastAPI + Motor (async MongoDB) at `0.0.0.0:8001`, all routes under `/api`.
  - Collections: `test_rates`, `doctors`, `visits`.
  - PDF via **ReportLab** (`/api/visits/{id}/receipt.pdf`, `.../ecg.pdf`).
  - WhatsApp `wa.me` link builders (English patient msgs; Marathi ANC msgs).
  - Auto RC + status computation on write (see rules below).
- **Frontend**: React + React Router + TanStack Query + Shadcn/UI + Tailwind. Sidebar layout, Manrope headings + IBM Plex Sans body. Toaster via `sonner`.
- **URLs**: Frontend uses `REACT_APP_BACKEND_URL`; backend uses `MONGO_URL` / `DB_NAME`.

## Business Rules Implemented
1. **RC (Revenue Commission)** = `rc_percent` (default 30%) of RC-eligible category charges (Routine + Special + USG + X-Ray + ECG + Cardiac + Consultation). Doppler & HSG excluded (matches sheet). Doctors with `rc_eligible=False` (JMDC, self, Prashant Shinde, Dalvi Hospital, KNH, FPA, etc.) yield RC=0.
2. **Status transitions**: `In Process` → `Sent` → `ECG Done` / `Receipt Updated` → `Completed` when `cash_balance = 0` AND every ordered test-type has its report field filled.
3. **Payment Alert** = "Pending" when `cash_balance > 0` and `visit.date < today`.
4. Patient ID auto-generated as `JM-YYYYMMDDHHMMSS` (IST).

## Personas
- **Front-desk staff** — registers patients, applies tests, records payments, generates receipts, opens WhatsApp reminder links.
- **Doctor / Reporting radiologist** — writes X-Ray/USG/ECG report text; opens PDF.
- **Owner / Accountant** — reviews Dashboard, month RC report, payment alerts.

## Implemented (2026-02)
- Backend endpoints: tests CRUD, doctors CRUD, visits CRUD, WhatsApp links, receipt PDF, ECG PDF, dashboard/stats, reports/rc, reports/payment-alerts, anc/followups, root `/api/`.
- Seed on startup: 43 test rates + 33 doctors (from the actual sheet).
- Frontend pages: Dashboard, Visits list, New/Edit Visit form, Visit detail (4 tabs), Test Master, Doctors, ANC Follow-ups, RC Report, Payment Alerts.
- CSV export from RC Report page.
- Testing subagent green: 20/20 backend pytest, all frontend E2E flows functional.

## Iteration 2 (2026-02) — WhatsApp Automation + CSV Import
- **CSV Import** — `POST /api/import/csv` (multipart file upload, `replace_all` toggle). Idempotent by `patient_id`. Parses dd/mm/yyyy dates, ₹-money cleanup, pipe-separated tests/prices, auto category detection. **Historical 2725 rows imported**. Non-RC-eligible doctors auto-zeroed for RC on import.
- **Sent-flags tracking** — `sent_flags` on Visit tracks per-message send state (welcome, bill, review, appointment, doctor_xray, doctor_usg, doctor_ecg, anc). Endpoints: `POST /api/visits/{id}/mark-sent/{kind}` and `unmark-sent/{kind}`.
- **Reminders queue** — `GET /api/reminders/queue` returns 5 buckets (welcomes, bills, doctor_reports, reviews, appointments).
- **Frontend Reminders page** + **Import CSV page** + Visit Detail sent-state chips + Dashboard reminders metric.
- Testing: 17/17 new backend tests pass.

## Iteration 3 (2026-02) — Auth, Finance Gating, Bill Rename, Today-only Reminders
- Reminders scope tightened; Receipt → Bill rename; Emergent Google Auth with `drprashant@jmdiagnostic.org` allowlist. 22/22 backend tests + E2E green.

## Iteration 9 (2026-02) — Google Review QR on Bill & ECG PDFs
- **Review QR footer** added to `generate_receipt_pdf` and `generate_ecg_pdf` — native ReportLab `QrCodeWidget` (no new deps).
- QR encodes `https://g.page/r/CQXt2bHXb1VMEBE/review` (the same short-link used in the WhatsApp review nudge from the original Apps Script).
- Layout: 22 mm QR on the left + friendly copy on the right ("Loved your visit? Scan the QR to leave us a Google review — it helps us serve you better and helps other families find us.") in a subtly-shaded card.
- PDF sizes: Bill 3.4 KB → 5.3 KB, ECG 2.9 KB → 4.8 KB (QR embedded).
- Verified visually via pdftoppm render.

## Iteration 8 (2026-02) — Conditional Reports + Brand Logo
- **Conditional Reports UI** — X-Ray / USG / ECG textareas (VisitForm) and preview cards (VisitDetail Reports tab) render **only** when a matching test type is present in the visit's `tests[]`. Otherwise a friendly placeholder tells staff no reports are needed.
- **JMD logo embedded everywhere**:
  - Sidebar top-left as inline SVG (`components/Logo.jsx`).
  - Browser favicon (`/public/logo.svg`) + runtime `document.title = "J M Diagnostic Centre"` (survives Emergent build layer's overrides).
  - All 4 backend PDFs (Bill, ECG, Monthly close-out, Per-doctor Payout, EOD Cash Sheet) — rendered as ReportLab shapes via `logo_drawing.py` (no image files needed).
- Testing: 14/14 backend tests + conditional-Reports & sidebar-logo E2E verified.

## Iteration 7 (2026-02) — Daily EOD Cash Sheet
- **`/eod`** page + **`/api/reports/eod`** & **`/api/reports/eod.pdf`** — open-access (front-desk generates it before handing over).
- Grand totals (Visits, Revenue, Discount, Payable, GPay, Cash, Balance) + Test-type breakdown + Collections by Staff + full per-visit table.
- PDF: grand-totals bar, breakdowns, per-visit table + **signature lines** for front-desk & supervisor sign-off (physical handover).
- Real July 17 data verified: 39 visits · ₹65,775 revenue · ₹32,705 GPay · ₹25,650 cash · ₹2,950 balance.
- Testing: 15/15 backend tests + frontend E2E all green.

## Iteration 6 (2026-02) — Re-engagement Campaign
- **Patient Master List enhanced** with re-engagement flow.
- `/api/reports/patient-master` new params: `dormant_days`, `min_ltv`, `only_unsent`. Each row now returns `days_since_last_visit`, `months_since_last_visit`, `reengaged_at`, and `wa_reengagement_link` (bilingual English + Marathi WhatsApp message pre-filled).
- `POST /api/reports/patient-master/mark-reengaged` + `/unmark-reengaged` — `reengagement_log` collection tracks who's been contacted (dedup by mobile).
- Frontend: quick presets (Dormant 90d + LTV ₹5K, 180d + LTV ₹10K, 1yr+), per-row Re-engage button (opens WhatsApp + auto-marks), Batch Re-engage header button, dormant-tier colour pills, dedicated "Dormant 90+ Days" metric card highlighting the opportunity.
- Real data: 6 dormant high-value patients (≥90d, ≥₹5K LTV) worth ₹25,200 — instantly actionable win-back candidates.
- Testing: 14/14 new backend + 21/21 regressions pass.

## Iteration 5 (2026-02) — Patient Master, Discount Audit & ECG Reports Registry
- **Patient Master List** (`/api/reports/patient-master`, finance-gated) — deduped by mobile via Mongo aggregation. Fields per row: patient_name, mobile, sex, age, visit_count, lifetime_value, lifetime_paid, lifetime_balance, lifetime_discount, first_visit_date, last_visit_date, doctors[]. Sorted by LTV desc. Supports q= search.
- **Discount Audit** (`/api/reports/discount-audit`, finance-gated) — filter by threshold (default ₹100) and optional month. Returns rows sorted by discount desc + `by_staff` aggregation of who approved. `— Unknown —` bucket for blank staff.
- **ECG Reports Registry** (`/api/reports/ecg`, OPEN access — front desk needs it) — list of visits with any ECG-type test. Filters by month, `only_with_findings`, and q. Returns findings snippet, sent_flags.
- Frontend pages: `/patients` (finance), `/discount-audit` (finance), `/ecg-reports` (open) — each with export CSV / preview / download / WhatsApp-and-mark-sent.
- Sidebar: ECG Reports in Open section (HeartPulse icon); Patient Master + Discount Audit added to Finance section with lock icons for non-whitelisted users.
- Testing: 21/21 new backend tests + 50/50 regressions pass.

## Iteration 4 (2026-02) — Status Auto-Progression + Monthly Close-Out
- **Status auto-updates on mark-sent** (upgrade-only, never downgrade):
  - `welcome` → **Welcome Sent** (rank 1)
  - `bill` → **Bill Sent** (rank 2)
  - `doctor_xray/usg/ecg` → **Report Sent** (rank 3)
  - `review` → **Completed** (rank 4)
  - `appointment`, `anc` → do NOT change status
- **Monthly Close-Out** — `GET /api/reports/monthly?month=YYYY-MM` (finance-gated). Doctor-wise groups sorted by RC desc with per-doctor: count, revenue, discount, payable, collected, balance, RC + patient rows.
- **PDF exports** (both finance-gated):
  - `GET /api/reports/monthly.pdf?month=YYYY-MM` — Landscape multi-doctor close-out (grand totals + per-doctor tables).
  - `GET /api/reports/monthly.pdf?month=YYYY-MM&doctor=<name>` — Per-doctor **RC Payout Statement** ready to print & hand over (includes signature line).
- Frontend `/monthly` page: 7 grand-total cards, doctor group cards with "Payout PDF" buttons, "Full PDF" header button, previous-month default.
- Visit list status filter updated; status pills gain distinct colors per rank.
- Testing: 28/28 new backend tests + 22/22 regressions pass.

## Deferred / P1 Backlog
- **P1** Auth (staff login) — currently open access per user choice.
- **P1** CSV / XLSX **import** of existing sheet data (users want to bring historical rows).
- **P1** Bulk WhatsApp send (send-all today's welcomes / bills from a batch page).
- **P2** Editable letterhead / logo upload for PDFs.
- **P2** Separate USG / X-Ray / ECG report templates with structured impression sections.
- **P2** Fine-grained per-category `rc_percent` override per doctor.
- **P2** Email report delivery (SendGrid) + SMS fallback for non-WhatsApp users.
- **P2** Dark mode toggle.

## Next Actions
1. Ask user which existing spreadsheet columns matter for import → build CSV import for `visits`.
2. Add login (JWT admin / Emergent Google) once user is ready.
3. Add PDF logo upload flow.

## Iteration 10 (2026-07) — Native ANC Follow-up Computation (Google-Sheet-free)
- **Objective:** Eliminate the Apps Script REGEXMATCH formula chain for antenatal follow-ups. Compute the next ANC scan + date entirely in Python from `lmp` + current `tests[]`.
- New `backend/anc_utils.py` with `compute_next_anc(tests, lmp)` returning `(next_scan_label, next_anc_date_YYYY_MM_DD)`.
- Rule table (derived from live sheet rows):
  - `USG Early Pregnancy` → **NT Scan (12-14 Weeks)** @ LMP + 12 weeks
  - `USG Nuchal Scan (NT Scan)` → **TIFFA Scan (18-20 Weeks)** @ LMP + 19 weeks
  - `USG Anomaly Scan` → **Growth Scan (28-32 Weeks)** @ LMP + 28 weeks
  - `USG Growth Scan` → **Routine / Doppler Scan (32-36 Weeks)** @ LMP + 36 weeks
  - Doppler-stage scans / non-pregnancy tests → no follow-up.
- `GET /api/anc/followups` refactored to iterate all `visits` with `lmp`, compute the next scan, and return only those inside a strict **±7-day window** grouped into `today` / `upcoming` / `overdue` (plus `missed` alias for BC and a `window` object).
- WhatsApp reminder messages now signed **"Team J M Diagnostic and Diabetes Centre"** via new `build_anc_reminder_msg` and `build_anc_overdue_msg` (English + Marathi bilingual).
- Dashboard `anc_today` counter also refactored to use `compute_next_anc` (kept in sync with the endpoint).
- Frontend `ANC.jsx` rebuilt into 3 clinical cards (Overdue / Due Today / Upcoming) with computed date, scan label, days-delta, and 1-click WhatsApp button.
- Testing: iteration_10 → 15/15 backend cases pass (100%).


## 2026-07-19 — RBAC (Role-Based Access Control)
- New user schema fields: `role` (`admin` | `finance` | `front_desk`), `active` (bool), `last_login_at`.
- Bootstrap: `ADMIN_ALLOWLIST` env auto-provisions admins on first login; everyone else → `front_desk`. Legacy allowlisted users backfilled to `finance` on next login.
- New backend endpoints (admin-only): `GET /api/admin/users`, `PATCH /api/admin/users/{id}` (role/active), `GET /api/admin/users/audit`.
- Deactivation revokes all sessions immediately. Admin cannot demote/deactivate self or the last active admin.
- New FE page `/admin/users` with role dropdown, active toggle, audit log. Nav item visible to admins only.
- `/auth/me` now returns `role`, `active`, `finance_access`, `admin_access`.
