# Data Controls & Report Exports (Phase 1)

**Date:** 2026-12-16
**Issue:** [#61 — Add PDF export for individual PARC cases and Excel export for all report data](https://github.com/sohaibbinmohsin/sanctuary/issues/61)
**Status:** Draft (pending builder check & user approval)

---

## 1. Intent & Why

PARC (Dr. Bilal) requested two missing export capabilities:
1. Exporting an **individual rescue case as a PDF** from the report detail page.
2. Exporting **collective rescue report data as an Excel (`.xlsx`) sheet**.

At the same time, Sanctuary's current export is a single **"Download my records"** button in `SettingsScreen.tsx` that only zips `animals.csv`, `treatments.csv`, `ledger.csv`, and animal photos—omitting rescue reports, report photos, ledger attachments, and checklists.

This design replaces that single button with a dedicated **Data Controls** page (`/settings/data`) and adds the in-context **Case PDF** and **Report Excel** exports requested in Issue #61.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Admin-only access:** Gate Data Controls, Report Excel export, and Case PDF export to `member.role === 'admin'`. (All current org creators are assigned `'admin'` on signup.)
- **Full, unredacted details for admins:** Include full reporter PII (`reporter_name`, `reporter_phone`, `reporter_cnic`) in both Case PDFs and Report Excel exports.
- **Individual Case PDF on `/reports/:id`:** A clean, printable A4 case dossier with case metadata, location, reporter details, stage timeline, linked animal info, and attached photos.
- **Collective Report Excel (`.xlsx`):** A structured 4-sheet workbook (`Summary`, `Rescue Reports`, `Linked Animals`, `Treatments`) accessible from both `/reports` and `/settings/data`.
- **Data Controls Page (`/settings/data`):** Replace the "Your data / Download my records" card in `SettingsScreen.tsx` with a link to Data Controls, offering full or filtered exports (datasets, date range, status, archived, media toggle) in `.zip` (CSVs + JSON + `.xlsx` + organized media folders) or `.xlsx` (Reports), with live step-by-step progress.
- **Offline-resilient:** Export all local SQLite data offline; use cached photos first and fetch remote R2 photos when online, clearly reporting any uncached photos skipped while offline.

### Non-Goals (Deferred to Phase 2)
- Data hosting / subprocessor / EU & GDPR disclosures and local device cache clearing.
- Google Drive backup integration (WhatsApp-style).
- Account / organization deletion and GDPR right-to-erasure flows.
- Migrating away from PowerSync.

### Anti-Goals
- Never expose unredacted exports or Data Controls to non-admin roles (`staff`, `volunteer`).
- Never bundle heavy PDF/Excel generation libraries into the initial app chunk; always lazy-load on export.
- Never fail the entire export if one R2 image is missing or offline—skip gracefully and report what was skipped.

---

## 3. Constraints

- **Architecture:** Offline-first React + Vite + PowerSync (`wa-sqlite`) + Supabase + Cloudflare R2.
- **Role check:** `useCurrentMember()` provides `member.role` (`'admin' | 'staff' | 'volunteer'`).
- **Schema completeness:** Exports must cover `rescue_reports`, `report_photos`, `animals`, `animal_statuses`, `animal_relationships`, `treatments`, `ledger_entries`, `ledger_categories`, `ledger_attachments`, `checklist_items`, `checklist_checks`, and `photos`.

---

## 4. Approaches Considered

### Approach 1: Client-side, lazy-loaded generation (Chosen)
- **How it works:** Dynamically import `jspdf` (paired with `html-to-image`, already installed, to render an A4 HTML dossier template for accurate Urdu/RTL + English text) and an Excel library (`exceljs` or `xlsx`) alongside the existing `jszip`, querying local SQLite and fetching R2 media with chunked progress updates.
- **Pros:** Works offline, renders Urdu/RTL script cleanly without font-shaping glitches, avoids Supabase Edge Function CPU/memory/timeout limits on large photo archives, zero extra server cost, and extends the existing `jszip` pattern in `src/shared/lib/export/`.
- **Trade-offs:** Very large photo archives (hundreds of MBs) depend on device RAM and keeping the browser tab open.

### Approach 2: Server-side generation via Supabase Edge Functions (Rejected)
- **How it works:** Edge Function queries Postgres, pulls R2 objects, builds PDF/XLSX/ZIP, and returns a download link.
- **Why rejected:** Fails completely offline, hits Edge Function memory/timeout limits on large photo zips, and adds temporary storage and egress overhead.

---

## 5. Detailed Design

### 5.1 Data Controls Page (`/settings/data`)
- **Navigation:** Replace the "Your data" download block in `SettingsScreen.tsx` with a card linking to `/settings/data` (shown only when `member?.role === 'admin'`). Route `/settings/data` guards on admin role.
- **Export Builder:**
  - **Presets:** "Full Shelter Archive (ZIP)" (all datasets + media) or "Custom / Filtered Export".
  - **Datasets:** Checkboxes for `Rescue Reports`, `Animals`, `Treatments`, `Ledger`, `Checklists`, and `Include Photos & Attachments`.
  - **Filters *(builder/design call)*:**
    - Date range (`from` / `to`): Filters each selected dataset by its primary date (`created_at` for Reports, `intake_date` for Animals, `treated_at` for Treatments, `entry_date` for Ledger, `check_date` for Checklists).
    - Separate `Report Status` filter (pipeline stages, shown when `Rescue Reports` is selected) and `Animal Status` filter (org's `animal_statuses`, shown when `Animals` is selected).
    - `Include archived` toggle.
    - `Photos & Attachments` exports media linked to the filtered parent records (`animals`, `rescue_reports`, `ledger_entries`).
  - **Format:**
    - `Complete Archive (.zip)`: Contains `csv/` (one CSV per selected dataset), `json/` (machine-readable JSON per dataset + `manifest.json` with org/filter metadata), `reports.xlsx` (when Rescue Reports is selected), and `media/` (`animals/`, `reports/`, `ledger/`).
    - `Reports Excel (.xlsx)`: Direct download of the 4-sheet workbook (available when Rescue Reports is selected).
  - **Progress UI:** Displays current phase and item count (e.g., *"Preparing records…"*, *"Fetching media 14 / 80…"*, *"Building archive…"*), plus a completion summary noting any skipped/offline media files.

### 5.2 Collective Report Excel (`.xlsx`)
- **Entry points:**
  1. **Reports List (`/reports`) *(design call)*:** Admin-only "Export Excel" button in the header/actions, exporting the currently visible/filtered reports (active tab + search query, with the active filter recorded on the `Summary` sheet).
  2. **Data Controls (`/settings/data`):** Via the Export Builder.
- **Workbook Structure (4 sheets):**
  1. **`Summary`**: Organization name, exported-by user, export timestamp, active filters, total report count, and counts grouped by `status` and `category`.
  2. **`Rescue Reports`**: One row per report with human-readable columns:
     `report_number`, `status`, `category`, `species`, `life_stage`, `animal_count`, `group_breakdown`, `chief_complaint`, `intake_source`, `transport_type`, `disposition_type`, `location_area`, `location_landmark`, `city`, `latitude`, `longitude`, `reporter_name`, `reporter_phone`, `reporter_cnic`, `legal_notes`, `dismissal_reason`, `stage_logged_at`, `stage_accepted_at`, `stage_dispatched_at`, `stage_attended_at`, `linked_animal_codes`, `photo_count`, `archived`, `created_at`, `updated_at`.
  3. **`Linked Animals`**: Animals referenced by the exported reports (`report_number`, `shelter_code`, `name`, `species`, `sex`, `status`, `intake_date`, `notes`).
  4. **`Treatments`**: Medical treatments for those linked animals (`report_number`, `shelter_code`, `treated_at`, `treatment_type`, `notes`).
- **Formatting:** Frozen header row on data sheets, auto-fitted column widths (with sensible max width and text wrapping for notes), human-readable dates and codes.

### 5.3 Individual Case PDF (`/reports/:id`) & Admin Urdu Support
- **Entry point:** Admin-only "Export PDF" button on `ReportDetailScreen.tsx`.
- **Urdu / RTL rendering:**
  - Case PDFs render an off-screen A4 HTML dossier template using `dir="auto"` and Urdu-capable font styling, captured via `html-to-image` into multi-page `jspdf` A4 output so Urdu and mixed English/Urdu text render accurately.
  - Admin report screens (`ReportsListScreen.tsx`, `ReportDetailScreen.tsx`, `ReportTimelineCard.tsx`, `ReportFactsGrid.tsx`) also apply `dir="auto"` and proper line-height/wrapping on user-entered fields (`chief_complaint`, `reporter_name`, `location_area`, `location_landmark`, `legal_notes`, `dismissal_reason`) so Urdu reports display cleanly in the admin UI.
- **A4 Dossier Layout:**
  - **Header:** Organization logo (from local cache / R2 if available) and name, `report_number`, status badge, created/updated timestamps.
  - **Case & Location:** Category, species, life stage, animal count & group breakdown, chief complaint, intake source, transport type, disposition type, area, landmark, city, GPS coordinates, legal notes, dismissal reason (if present).
  - **Reporter Details (full, unredacted):** Name, phone, CNIC.
  - **Stage Timeline:** Logged → Accepted → Dispatched → Attended timestamps.
  - **Linked Animal(s):** Shelter code, name, species, current status (if linked).
  - **Attached Photos:** Embedded image grid from `report_photos` (local cache first, then R2; placeholder note if unavailable offline).
- **Filename:** `case-<report_number>-<YYYY-MM-DD>.pdf`.

---

## 6. Left to the Builder

- Exact choice between `exceljs` and `xlsx` for `.xlsx` generation (preferring whichever cleanly supports frozen headers, column widths, and browser bundling).
- Exact UI layout/styling of `/settings/data` and export buttons using Sanctuary's existing CSS/UI components (`PageHeader`, `Button`, `panel`, etc.).
- Chunking / event-loop yielding strategy during large media fetches so the progress bar stays smooth.
- Unit and component test structure (e.g., verifying workbook sheets/columns, CSV/JSON completeness, admin gating, `dir="auto"` Urdu rendering, and PDF/export domain helpers).
